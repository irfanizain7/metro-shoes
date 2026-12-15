from rest_framework.authentication import TokenAuthentication
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import Address, Order
from .services import (MAX_QTY, OrderError, cancel_order, make_rate_lock, order_payload,
                       place_order, validate_address)

MAX_ADDRESSES = 5  # A2


def address_payload(a):
    return {"id": a.pk, "fullName": a.full_name, "phone": a.phone, "line1": a.line1,
            "line2": a.line2, "city": a.city, "province": a.province,
            "postcode": a.postcode, "country": a.country}


@api_view(["GET", "POST"])
@authentication_classes([TokenAuthentication])
@permission_classes([IsAuthenticated])
def addresses(request):
    if request.method == "GET":
        return Response([address_payload(a) for a in request.user.addresses.all()])
    data = request.data
    country = data.get("country")
    if country not in ("PK", "UK"):
        return Response({"errors": {"country": "Choose Pakistan or United Kingdom."}}, status=400)
    if request.user.addresses.count() >= MAX_ADDRESSES:
        return Response({"errors": {"form": "You can save up to 5 addresses. Delete one first."}}, status=400)
    errors = validate_address(data, country)
    if errors:
        return Response({"errors": errors}, status=400)
    a = Address.objects.create(
        user=request.user, full_name=data["fullName"].strip(), phone=data["phone"].replace(" ", ""),
        line1=data["line1"].strip(), line2=(data.get("line2") or "").strip(),
        city=(data.get("city") or "").strip(), province=(data.get("province") or "").strip(),
        postcode=(data.get("postcode") or "").strip().upper(), country=country)
    return Response(address_payload(a), status=201)


@api_view(["DELETE"])
@authentication_classes([TokenAuthentication])
@permission_classes([IsAuthenticated])
def address_detail(request, pk):
    deleted, _ = Address.objects.filter(pk=pk, user=request.user).delete()
    return Response(status=204 if deleted else 404)


@api_view(["POST"])
@authentication_classes([TokenAuthentication])
@permission_classes([IsAuthenticated])
def checkout_start(request):
    """Locks the exchange rate for 30 minutes (A4)."""
    token, rate, expires = make_rate_lock()
    return Response({"rateLock": token, "rate": float(rate), "expiresAt": expires.isoformat()})


@api_view(["GET", "POST"])
@authentication_classes([TokenAuthentication])
@permission_classes([IsAuthenticated])
def orders(request):
    if request.method == "GET":
        qs = Order.objects.filter(user=request.user).prefetch_related("items", "log").order_by("-placed_at")
        return Response([order_payload(o) for o in qs])
    try:
        order = place_order(request.user, request.data)
    except OrderError as e:
        return Response({"error": e.message}, status=e.status)
    return Response(order_payload(order), status=201)


@api_view(["GET"])
@authentication_classes([TokenAuthentication])
@permission_classes([IsAuthenticated])
def order_detail(request, number):
    order = Order.objects.filter(number=number, user=request.user).first()
    if order is None:
        return Response({"error": "Order not found."}, status=404)
    return Response(order_payload(order))


@api_view(["POST"])
@authentication_classes([TokenAuthentication])
@permission_classes([IsAuthenticated])
def order_cancel(request, number):
    order = Order.objects.filter(number=number, user=request.user).first()
    if order is None:
        return Response({"error": "Order not found."}, status=404)
    try:
        order = cancel_order(order, request.user.email, by_customer=True,
                             note="Cancelled by customer")
    except OrderError as e:
        return Response({"error": e.message}, status=e.status)
    return Response(order_payload(order))


@api_view(["POST"])
@authentication_classes([TokenAuthentication])
@permission_classes([IsAuthenticated])
def order_return(request, number):
    from .staff import request_return
    order = Order.objects.filter(number=number, user=request.user).first()
    if order is None:
        return Response({"error": "Order not found."}, status=404)
    try:
        order = request_return(order, request.user)
    except OrderError as e:
        return Response({"error": e.message}, status=e.status)
    return Response(order_payload(order))
