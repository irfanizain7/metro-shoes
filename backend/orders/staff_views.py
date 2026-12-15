from django.utils import timezone
from rest_framework.authentication import TokenAuthentication
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response

from catalog.models import StockMovement, StockRecord, Variant
from core.models import Setting

from . import staff
from .models import Order
from .services import OrderError, order_payload


class IsStaff(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and staff.is_staff(request.user))


def staff_view(methods):
    def wrap(fn):
        fn = permission_classes([IsAuthenticated, IsStaff])(fn)
        fn = authentication_classes([TokenAuthentication])(fn)
        return api_view(methods)(fn)
    return wrap


def staff_order_payload(o):
    data = order_payload(o)
    data.update({
        "customer": {"name": o.user.first_name, "email": o.user.email, "mobile": o.user.mobile},
        "contacts": [{"method": c.method, "outcome": c.outcome, "notes": c.notes,
                      "by": c.recorded_by, "at": c.at.isoformat()} for c in o.contacts.all().order_by("at")],
        "contactsLeft": max(0, staff.MAX_CONTACTS - o.contacts.count()),
        "secondsToDeadline": int((o.confirm_deadline - timezone.now()).total_seconds()),
    })
    return data


def _payload(o, user):
    data = staff_order_payload(o)
    data["nextStatuses"] = [s for s, roles in staff.TRANSITIONS.get(o.status, {}).items() if user.role in roles]
    data["canConfirm"] = o.status == "awaiting_confirmation" and user.role in staff.HANDLER
    data["canCancel"] = o.status in ("awaiting_confirmation", "confirmed", "picking_packing") \
        and user.role in staff.HANDLER
    data["refundMethod"] = staff.refund_method(o)
    return data


def _get(number):
    return Order.objects.select_related("user").prefetch_related("items", "log", "contacts") \
        .filter(number=number).first()


def _run(fn, *args, **kwargs):
    try:
        return fn(*args, **kwargs), None
    except OrderError as e:
        return None, Response({"error": e.message}, status=e.status)


@staff_view(["GET"])
def dashboard(request):
    return Response(staff.dashboard())


@staff_view(["GET"])
def order_queue(request):
    qs = Order.objects.select_related("user").prefetch_related("items", "log", "contacts")
    status = request.query_params.get("status")
    if status:
        qs = qs.filter(status=status)
    qs = qs.order_by("confirm_deadline" if status == "awaiting_confirmation" else "-placed_at")[:100]
    return Response([_payload(o, request.user) for o in qs])


@staff_view(["GET"])
def order_detail(request, number):
    o = _get(number)
    return Response(_payload(o, request.user)) if o else Response({"error": "Order not found."}, status=404)


@staff_view(["POST"])
def contact(request, number):
    o = _get(number)
    if o is None:
        return Response({"error": "Order not found."}, status=404)
    d = request.data
    if d.get("method") not in ("phone", "email", "sms") or d.get("outcome") not in \
            ("confirmed", "amended", "cancelled", "no_response"):
        return Response({"error": "Choose a contact method and an outcome."}, status=400)
    _, err = _run(staff.record_contact, o, request.user, d["method"], d["outcome"], d.get("notes", ""))
    return err or Response(_payload(_get(number), request.user))


@staff_view(["POST"])
def confirm(request, number):
    o = _get(number)
    if o is None:
        return Response({"error": "Order not found."}, status=404)
    _, err = _run(staff.confirm_order, o, request.user)
    return err or Response(_payload(_get(number), request.user))


@staff_view(["POST"])
def set_status(request, number):
    o = _get(number)
    if o is None:
        return Response({"error": "Order not found."}, status=404)
    d = request.data
    _, err = _run(staff.change_status, o, request.user, d.get("status", ""),
                  d.get("courier", ""), d.get("trackingNumber", ""), d.get("note", ""))
    return err or Response(_payload(_get(number), request.user))


@staff_view(["POST"])
def cancel(request, number):
    o = _get(number)
    if o is None:
        return Response({"error": "Order not found."}, status=404)
    _, err = _run(staff.staff_cancel, o, request.user, request.data.get("reason", ""))
    return err or Response(_payload(_get(number), request.user))


@staff_view(["POST"])
def receive_return(request, number):
    o = _get(number)
    if o is None:
        return Response({"error": "Order not found."}, status=404)
    _, err = _run(staff.receive_return, o, request.user, bool(request.data.get("resellable")))
    return err or Response(_payload(_get(number), request.user))


@staff_view(["GET"])
def stock_list(request):
    threshold = (Setting.objects.first() or Setting()).low_stock_threshold
    rows = []
    for s in StockRecord.objects.select_related("variant__product").order_by("on_hand", "variant__sku"):
        v = s.variant
        rows.append({"variantId": v.pk, "sku": v.sku, "name": v.product.name, "colour": v.colour,
                     "size": v.size, "onHand": s.on_hand, "reserved": s.reserved,
                     "available": s.on_hand - s.reserved, "low": s.on_hand <= threshold})
    return Response({"threshold": threshold, "rows": rows})


@staff_view(["POST"])
def stock_adjust(request, variant_id):
    v = Variant.objects.filter(pk=variant_id).first()
    if v is None:
        return Response({"error": "Variant not found."}, status=404)
    try:
        delta = int(request.data.get("delta"))
    except (TypeError, ValueError):
        return Response({"error": "Enter a whole number, for example 10 or -2."}, status=400)
    if delta == 0:
        return Response({"error": "The change cannot be zero."}, status=400)
    _, err = _run(staff.adjust_stock, v, request.user, delta, request.data.get("reason", ""))
    return err or Response({"ok": True})


@staff_view(["GET"])
def stock_history(request, variant_id):
    rows = StockMovement.objects.filter(variant_id=variant_id).order_by("-created_at")[:50]
    return Response([{"quantity": m.quantity, "reason": m.reason, "order": m.order_number,
                      "by": m.user, "at": m.created_at.isoformat()} for m in rows])
