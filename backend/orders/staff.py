"""Back-office rules: confirmation, stage changes, returns, stock (Annexe A10-A14)."""
from datetime import timedelta

from django.db import transaction
from django.db.models import Count, Sum
from django.utils import timezone

from catalog.models import StockRecord, Variant
from core.models import Setting

from .models import ContactAttempt, Order
from .services import (OrderError, cancel_order, log_movement, log_status,
                       notify_customer)

MAX_CONTACTS = 3          # A10
MAX_REDELIVERY = 2        # A11: up to two further attempts
RETURN_DAYS = 14          # A13

HANDLER = {"handler", "admin"}
WAREHOUSE = {"warehouse", "admin"}

# status -> {next status: roles allowed}
TRANSITIONS = {
    "confirmed": {"picking_packing": WAREHOUSE},
    "picking_packing": {"dispatched": WAREHOUSE},
    "dispatched": {"out_for_delivery": WAREHOUSE},
    "out_for_delivery": {"delivered": WAREHOUSE, "not_delivered": WAREHOUSE},
    "not_delivered": {"out_for_delivery": WAREHOUSE, "return_to_sender": WAREHOUSE},
    "return_requested": {"return_received": WAREHOUSE},
    "return_received": {"refunded": HANDLER},
}


def is_staff(user):
    return user.role in ("handler", "warehouse", "admin")


def locked_stocks(order):
    items = list(order.items.select_related("variant__product"))
    stocks = {
        s.variant_id: s
        for s in StockRecord.objects.select_for_update()
        .filter(variant_id__in=[i.variant_id for i in items]).order_by("variant_id")
    }
    return items, stocks


def record_contact(order, staff, method, outcome, notes=""):
    if order.status != "awaiting_confirmation":
        raise OrderError("Contact attempts are only recorded while an order awaits confirmation.")
    if order.contacts.count() >= MAX_CONTACTS:
        raise OrderError("The maximum of 3 contact attempts has been reached. Cancel the order or confirm it.")
    return ContactAttempt.objects.create(order=order, method=method, outcome=outcome,
                                         notes=notes[:300], recorded_by=staff.email)


@transaction.atomic
def confirm_order(order, staff):
    """A12: confirmed -> on_hand - qty and reserved - qty."""
    if staff.role not in HANDLER:
        raise OrderError("Only an Order Handler or Administrator can confirm orders.", 403)
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.status != "awaiting_confirmation":
        raise OrderError("This order is not awaiting confirmation.")
    if not order.contacts.filter(outcome__in=("confirmed", "amended")).exists():
        raise OrderError("Record a contact attempt with the outcome 'Confirmed' first: the customer must be contacted before an order is confirmed.")
    items, stocks = locked_stocks(order)
    for it in items:
        s = stocks[it.variant_id]
        s.on_hand -= it.quantity
        s.reserved -= it.quantity
        s.save(update_fields=["on_hand", "reserved"])
        log_movement(it.variant, -it.quantity, "Sold (order confirmed)", order, staff.email)
    order.status = "confirmed"
    order.save(update_fields=["status"])
    log_status(order, "awaiting_confirmation", "confirmed", staff.email, "Confirmed with customer")
    notify_customer(order, f"Order {order.number} confirmed",
                    "Your order is confirmed and will be packed shortly.")
    return order


@transaction.atomic
def change_status(order, staff, new_status, courier="", tracking="", note=""):
    order = Order.objects.select_for_update().get(pk=order.pk)
    old = order.status
    allowed = TRANSITIONS.get(old, {})
    if new_status not in allowed:
        raise OrderError(f"An order that is '{order.get_status_display()}' cannot move to '{new_status.replace('_', ' ')}'.")
    if staff.role not in allowed[new_status]:
        raise OrderError("Your role is not allowed to make this change.", 403)

    if new_status == "dispatched":
        if not courier.strip() or not tracking.strip():
            raise OrderError("Enter the courier and tracking number before dispatching.")
        order.courier, order.tracking_number = courier.strip(), tracking.strip()
    if new_status == "out_for_delivery" and old == "not_delivered":
        failed = order.log.filter(to_status="not_delivered").count()
        if failed > MAX_REDELIVERY:
            raise OrderError("The maximum number of delivery attempts has been reached. Mark it Return to sender.")
    if new_status == "delivered":
        order.delivered_at = timezone.now()
        if order.payment_method == "cod":
            order.payment_status = "paid"
    if new_status == "return_to_sender":
        items, stocks = locked_stocks(order)
        for it in items:
            s = stocks[it.variant_id]
            s.on_hand += it.quantity              # A12: returned to sender -> on_hand + qty
            s.save(update_fields=["on_hand"])
            log_movement(it.variant, it.quantity, "Restocked (returned to sender)", order, staff.email)
        if order.payment_status == "paid":
            order.payment_status = "refunded"
    if new_status == "refunded":
        order.payment_status = "refunded"

    order.status = new_status
    order.save()
    log_status(order, old, new_status, staff.email, note)
    notify_customer(order, f"Order {order.number}: {order.get_status_display()}",
                    f"Your order status is now: {order.get_status_display()}."
                    + (f" Courier {order.courier}, tracking {order.tracking_number}." if new_status == "dispatched" else ""))
    return order


def staff_cancel(order, staff, reason):
    if staff.role not in HANDLER:
        raise OrderError("Only an Order Handler or Administrator can cancel orders.", 403)
    if not reason.strip():
        raise OrderError("Enter a reason for the cancellation.")
    return cancel_order(order, staff.email, by_customer=False, note=f"Cancelled by staff: {reason.strip()}")


def returnable_items(order):
    """A13: jewellery is excluded from returns."""
    return [i for i in order.items.select_related("variant__product")
            if i.variant.product.sub_category.strip().lower() != "jewellery"]


@transaction.atomic
def request_return(order, user):
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.status != "delivered" or order.delivered_at is None:
        raise OrderError("Only delivered orders can be returned.")
    if timezone.now() - order.delivered_at > timedelta(days=RETURN_DAYS):
        raise OrderError("The 14 day return period for this order has ended.")
    eligible = returnable_items(order)
    if not eligible:
        raise OrderError("Jewellery cannot be returned, so this order has nothing eligible for return.")
    any_sale = any(i.on_sale for i in eligible)
    note = "Return requested" + (" (sale items: store credit only)" if any_sale else "")
    order.status = "return_requested"
    order.save(update_fields=["status"])
    log_status(order, "delivered", "return_requested", user.email, note)
    notify_customer(order, f"Return requested for {order.number}", note + ". We will email you when it is received.")
    return order


@transaction.atomic
def receive_return(order, staff, resellable):
    """A12/A13: only resellable returns go back on the shelf."""
    if staff.role not in WAREHOUSE:
        raise OrderError("Only Warehouse staff or an Administrator can receive returns.", 403)
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.status != "return_requested":
        raise OrderError("This order has no open return request.")
    items, stocks = locked_stocks(order)
    eligible_ids = {i.pk for i in returnable_items(order)}
    if resellable:
        for it in items:
            if it.pk in eligible_ids:
                s = stocks[it.variant_id]
                s.on_hand += it.quantity
                s.save(update_fields=["on_hand"])
                log_movement(it.variant, it.quantity, "Restocked (resellable return)", order, staff.email)
    order.status = "return_received"
    order.save(update_fields=["status"])
    log_status(order, "return_requested", "return_received", staff.email,
               "Resellable: restocked" if resellable else "Not resellable: not restocked")
    notify_customer(order, f"Return received for {order.number}", "We received your return and will process the refund.")
    return order


def refund_method(order):
    """A13: sale items are refunded as store credit only."""
    return "store credit" if any(i.on_sale for i in order.items.all()) else "the original payment method"


@transaction.atomic
def adjust_stock(variant, staff, delta, reason):
    if staff.role not in WAREHOUSE:
        raise OrderError("Only Warehouse staff or an Administrator can adjust stock.", 403)
    if not reason.strip():
        raise OrderError("Enter a reason for the stock adjustment.")
    s = StockRecord.objects.select_for_update().get(variant=variant)
    if s.on_hand + delta < s.reserved:
        raise OrderError("Stock cannot fall below the quantity already reserved for customers.")
    s.on_hand += delta
    s.save(update_fields=["on_hand"])
    from catalog.models import StockMovement
    StockMovement.objects.create(variant=variant, quantity=delta, reason=f"Adjustment: {reason.strip()}"[:60],
                                 user=staff.email)
    return s


def dashboard():
    today = timezone.localdate()
    live = Order.objects.exclude(status="cancelled")
    by_status = dict(Order.objects.values_list("status").annotate(n=Count("id")))
    todays = live.filter(placed_at__date=today)
    sales = {}
    for cur in ("PKR", "GBP"):
        sales[cur] = float(todays.filter(currency=cur).aggregate(t=Sum("total"))["t"] or 0)
    threshold = (Setting.objects.first() or Setting()).low_stock_threshold
    low = StockRecord.objects.filter(on_hand__lte=threshold).count()
    best = (live.values("items__name").annotate(q=Sum("items__quantity")).exclude(items__name=None)
            .order_by("-q")[:5])
    return {
        "byStatus": by_status,
        "ordersToday": todays.count(),
        "salesToday": sales,
        "awaitingConfirmation": by_status.get("awaiting_confirmation", 0),
        "lowStock": low,
        "bestSellers": [{"name": b["items__name"], "quantity": b["q"]} for b in best],
    }
