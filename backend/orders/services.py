"""Order business rules (Annexe A5, A6, A9, A10, A12, A13).

Everything that changes stock happens inside transaction.atomic() with the
stock rows locked using select_for_update(), so two customers can never
both buy the last unit (NFR11 / risk R4).
"""
import re
from datetime import timedelta
from decimal import Decimal

from django.core import signing
from django.db import transaction
from django.utils import timezone
from rest_framework.authtoken.models import Token

from catalog.models import StockMovement, StockRecord, Variant
from core.models import Setting
from core.notify import notify
from core.pricing import DEFAULTS, Line, Promo, q2, quote as price_quote, to_region

from . import gateway
from .models import Address, Order, OrderItem, OrderStatusLog, PromoCode

MAX_QTY = 5                           # A5
RATE_MAX_AGE = timedelta(hours=72)    # A4
RATE_LOCK_SECONDS = 30 * 60           # A4
STAFF_ALERT = "staff@metroshoes.local"
UK_POSTCODE = re.compile(r"^[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$", re.I)


class OrderError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.message = message
        self.status = status


# ---------------------------------------------------------------- helpers
def optional_user(request):
    """The user for a valid 'Authorization: Token x' header, or None for guests."""
    header = request.headers.get("Authorization", "")
    if header.startswith("Token "):
        tok = Token.objects.filter(key=header[6:].strip()).select_related("user").first()
        if tok:
            return tok.user
    return None


def get_rate():
    s = Setting.objects.first() or Setting.objects.create()
    return s.exchange_rate, s.rate_updated_at


def make_rate_lock():
    rate, _ = get_rate()
    token = signing.dumps({"rate": str(rate)}, salt="ratelock")
    return token, rate, timezone.now() + timedelta(seconds=RATE_LOCK_SECONDS)


def read_rate_lock(token):
    try:
        return Decimal(signing.loads(token, salt="ratelock", max_age=RATE_LOCK_SECONDS)["rate"])
    except signing.BadSignature:
        raise OrderError(
            "Your checkout session expired after 30 minutes and prices were refreshed. "
            "Please review your order and try again.", 409)


def notify_customer(order, subject, body):
    """A11: the customer is told by email and SMS at every status change."""
    notify(order.user.email, subject, body)
    notify(order.user.mobile, "SMS: " + subject, body)


def loyalty_pct(user):
    """A6 tiers, from spend on delivered (not returned) orders in the last 12 months."""
    if user is None:
        return Decimal("0")
    cutoff = timezone.now() - timedelta(days=365)
    spend = sum(
        (o.spend_pkr for o in Order.objects.filter(user=user, status="delivered", placed_at__gte=cutoff)),
        Decimal("0"),
    )
    if spend >= 150000:
        return Decimal("10")
    if spend >= 50000:
        return Decimal("5")
    return Decimal("0")


def resolve_promo(code, user):
    """Returns a PromoCode, or raises OrderError with the specific reason (A6)."""
    if not code or not code.strip():
        return None
    pc = PromoCode.objects.filter(code__iexact=code.strip()).first()
    if pc is None or not pc.active:
        raise OrderError("That promo code is not recognised.")
    today = timezone.localdate()
    if today < pc.start_date:
        raise OrderError("That promo code is not valid yet.")
    if today > pc.end_date:
        raise OrderError("That promo code has expired.")
    used = Order.objects.filter(promo_code=pc.code).exclude(status="cancelled")
    if pc.total_limit is not None and used.count() >= pc.total_limit:
        raise OrderError("That promo code has been fully used.")
    if pc.per_customer_limit is not None and user is not None \
            and used.filter(user=user).count() >= pc.per_customer_limit:
        raise OrderError("You have already used that promo code the maximum number of times.")
    return pc


def build_quote(user, region, items, promo_code="", payment="card", rate_override=None):
    """Prices a bag. Returns (quote, [(variant, qty)], promo_obj, rate)."""
    live_rate, _ = get_rate()
    rate = rate_override or live_rate

    merged = {}                          # the same variant listed twice is one line
    for i in items:
        vid = int(i["variantId"])
        merged[vid] = merged.get(vid, 0) + int(i["quantity"])
    variants = {v.pk: v for v in Variant.objects.filter(pk__in=merged).select_related("product")}

    lines, resolved = [], []
    for vid, qty in merged.items():
        v = variants.get(vid)
        if v is None:
            continue
        qty = max(1, min(qty, MAX_QTY))
        lines.append(Line(v.product.category, v.price_pkr, qty, v.sale_price_pkr))
        resolved.append((v, qty))

    errors, promo, promo_obj = [], None, None
    try:
        promo_obj = resolve_promo(promo_code, user)
    except OrderError as e:
        errors.append(e.message)
    if promo_obj:
        if lines and all(l.pkr_sale_price is not None for l in lines):
            errors.append("Promo codes are not valid on sale items.")
            promo_obj = None
        else:
            promo = Promo(promo_obj.kind, promo_obj.value, promo_obj.min_spend_pkr)

    result = price_quote(lines, region, rate, loyalty_pct(user), promo, payment)
    result.errors = errors + result.errors
    return result, resolved, promo_obj, rate


def validate_address(data, region):
    errors = {}
    name = (data.get("fullName") or "").strip()
    phone = (data.get("phone") or "").replace(" ", "")
    line1 = (data.get("line1") or "").strip()
    city = (data.get("city") or "").strip()
    province = (data.get("province") or "").strip()
    postcode = (data.get("postcode") or "").strip().upper()
    if len(name) < 2:
        errors["fullName"] = "Enter the recipient's name."
    if not re.fullmatch(r"\+?\d{10,14}", phone):
        errors["phone"] = "Enter a valid phone number."
    if len(line1) < 5:
        errors["line1"] = "Enter the street address."
    if region == "PK":
        if not city:
            errors["city"] = "City is required."
        if not province:
            errors["province"] = "Province is required."
    else:
        if not UK_POSTCODE.match(postcode):
            errors["postcode"] = "Enter a valid UK postcode, for example SW1A 1AA."
    return errors


def _next_order_number():
    prefix = "MS-" + timezone.localdate().strftime("%Y%m%d") + "-"
    last = Order.objects.filter(number__startswith=prefix).order_by("-number").first()
    seq = int(last.number.split("-")[-1]) + 1 if last else 1
    return f"{prefix}{seq:04d}"


def log_status(order, old, new, who="system", note=""):
    OrderStatusLog.objects.create(order=order, from_status=old, to_status=new, changed_by=who, note=note)


def log_movement(variant, qty, reason, order, who="system"):
    StockMovement.objects.create(variant=variant, quantity=qty, reason=reason,
                                 order_number=order.number, user=who)


# ------------------------------------------------------------ place order
@transaction.atomic
def place_order(user, data):
    """A10 step 1: validate, reserve stock, create the order, notify."""
    if not user.email_verified:
        raise OrderError("Please verify your email address before placing an order.", 403)

    payment = data.get("paymentMethod")
    if payment not in ("card", "cod", "bank"):
        raise OrderError("Choose a payment method.")
    addr = Address.objects.filter(pk=data.get("addressId"), user=user).first()
    if addr is None:
        raise OrderError("Choose a delivery address.")
    region = addr.country                    # A4: checkout currency follows the delivery country
    if payment in ("cod", "bank") and region != "PK":
        raise OrderError("Cash on delivery and bank transfer are available in Pakistan only.")

    rate_override = read_rate_lock(data["rateLock"]) if data.get("rateLock") else None
    live_rate, rate_at = get_rate()
    if region == "UK" and timezone.now() - rate_at > RATE_MAX_AGE:
        raise OrderError("UK checkout is temporarily unavailable because the exchange rate is out of date.", 503)

    items = data.get("items") or []
    if not items:
        raise OrderError("Your bag is empty.")

    result, resolved, promo_obj, rate = build_quote(
        user, region, items, data.get("promoCode", ""), payment, rate_override)
    if result.errors:
        raise OrderError(result.errors[0])
    if not resolved:
        raise OrderError("Your bag is empty.")

    # Lock the stock rows in a fixed order so two buyers of the last unit are serialised (A12)
    stocks = {
        s.variant_id: s
        for s in StockRecord.objects.select_for_update()
        .filter(variant_id__in=[v.pk for v, _ in resolved]).order_by("variant_id")
    }
    for v, qty in resolved:
        s = stocks.get(v.pk)
        if s is None or qty > s.on_hand - s.reserved:
            raise OrderError(
                f"Sorry, {v.product.name} ({v.size}, {v.colour}) is no longer available "
                f"in the quantity you chose.", 409)

    card = {}
    if payment == "card":
        try:
            card = gateway.tokenize_card(data.get("card") or {})
        except gateway.PaymentError as e:
            raise OrderError(str(e))

    now = timezone.now()
    hours = 48 if payment == "bank" else 24
    spend_pkr = result.total if region == "PK" else q2(result.total * rate)
    order = Order.objects.create(
        number=_next_order_number(), user=user, region=region, currency=result.currency,
        payment_method=payment,
        payment_status={"card": "paid", "cod": "pending_cod", "bank": "awaiting_payment"}[payment],
        card_token=card.get("token", ""), card_last4=card.get("last4", ""),
        address={"fullName": addr.full_name, "phone": addr.phone, "line1": addr.line1,
                 "line2": addr.line2, "city": addr.city, "province": addr.province,
                 "postcode": addr.postcode, "country": addr.country},
        exchange_rate=rate, promo_code=promo_obj.code if promo_obj else "",
        goods_full=result.goods_full, goods_sale=result.goods_sale, bundle=result.bundle,
        loyalty=result.loyalty, promo=result.promo, goods_after=result.goods_after,
        delivery=result.delivery, cod_fee=result.cod_fee, total=result.total,
        tax_included=result.tax_included, spend_pkr=spend_pkr,
        confirm_deadline=now + timedelta(hours=hours),
    )
    for v, qty in resolved:
        unit = to_region(v.sale_price_pkr or v.price_pkr, region, rate, DEFAULTS)
        OrderItem.objects.create(
            order=order, variant=v, sku=v.sku, name=v.product.name, category=v.product.category,
            colour=v.colour, size=v.size, unit_price=unit, on_sale=v.sale_price_pkr is not None,
            quantity=qty, line_total=unit * qty)
        stocks[v.pk].reserved += qty                 # A12: order placed, reserved + quantity
        stocks[v.pk].save(update_fields=["reserved"])
        log_movement(v, qty, "Reserved (order placed)", order, user.email)
    log_status(order, "", "awaiting_confirmation", user.email, "Order placed")

    notify_customer(order, f"Order {order.number} received",
                    "Order received – we will contact you to confirm it.")
    notify(STAFF_ALERT, f"NEW ORDER {order.number}",
           f"Awaiting confirmation. Confirm before {order.confirm_deadline:%Y-%m-%d %H:%M}.")
    return order


# ----------------------------------------------------------------- cancel
@transaction.atomic
def cancel_order(order, actor, by_customer=True, note="Cancelled"):
    """A12/A13: release the reservation, or put confirmed stock back on hand."""
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.status == "cancelled":
        raise OrderError("This order is already cancelled.")
    if by_customer and order.status not in ("awaiting_confirmation", "confirmed"):
        raise OrderError("This order can no longer be cancelled online. Please contact Metro Shoes.")
    if order.status not in ("awaiting_confirmation", "confirmed", "picking_packing"):
        raise OrderError("This order cannot be cancelled at its current stage.")

    items = list(order.items.select_related("variant"))
    stocks = {
        s.variant_id: s
        for s in StockRecord.objects.select_for_update()
        .filter(variant_id__in=[i.variant_id for i in items]).order_by("variant_id")
    }
    for it in items:
        s = stocks[it.variant_id]
        if order.status == "awaiting_confirmation":
            s.reserved -= it.quantity                # cancelled before confirmation
            log_movement(it.variant, it.quantity, "Reservation released (order cancelled)", order, actor)
        else:
            s.on_hand += it.quantity                 # cancelled after confirmation
            log_movement(it.variant, it.quantity, "Stock restored (cancelled after confirmation)", order, actor)
        s.save(update_fields=["on_hand", "reserved"])

    old = order.status
    order.status = "cancelled"
    if order.payment_status == "paid":
        order.payment_status = "refunded"            # sandbox: refunded to the original card
    order.save(update_fields=["status", "payment_status"])
    log_status(order, old, "cancelled", actor, note)
    notify_customer(order, f"Order {order.number} cancelled", note)
    return order


# ---------------------------------------------------------------- payload
def order_payload(order):
    return {
        "number": order.number, "status": order.status,
        "statusLabel": order.get_status_display(),
        "region": order.region, "currency": order.currency,
        "paymentMethod": order.payment_method, "paymentStatus": order.payment_status,
        "cardLast4": order.card_last4,
        "placedAt": order.placed_at.isoformat(),
        "confirmDeadline": order.confirm_deadline.isoformat(),
        "address": order.address,
        "trackingNumber": order.tracking_number, "courier": order.courier,
        "goodsFull": float(order.goods_full), "goodsSale": float(order.goods_sale),
        "bundle": float(order.bundle), "loyalty": float(order.loyalty), "promo": float(order.promo),
        "promoCode": order.promo_code, "delivery": float(order.delivery),
        "codFee": float(order.cod_fee), "total": float(order.total),
        "taxIncluded": float(order.tax_included),
        "canCancel": order.status in ("awaiting_confirmation", "confirmed"),
        "canReturn": order.status == "delivered" and order.delivered_at is not None
        and timezone.now() - order.delivered_at <= timedelta(days=14),
        "deliveredAt": order.delivered_at.isoformat() if order.delivered_at else None,
        "items": [{"name": i.name, "sku": i.sku, "colour": i.colour, "size": i.size,
                   "quantity": i.quantity, "unitPrice": float(i.unit_price),
                   "lineTotal": float(i.line_total)} for i in order.items.all()],
        "timeline": [{"status": l.to_status, "at": l.at.isoformat(), "note": l.note}
                     for l in order.log.all().order_by("at")],
    }
