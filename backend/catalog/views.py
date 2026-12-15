import json
from decimal import Decimal

from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from core.models import Setting
from core.pricing import DEFAULTS, q2
from orders.services import OrderError, build_quote, optional_user, read_rate_lock
from .models import Product


def product_list(request):
    setting = Setting.objects.first()
    rate = setting.exchange_rate if setting else Decimal("375")

    products = (
        Product.objects.filter(status="active")
        .prefetch_related("variants__stock")
        .order_by("-created_at")
    )

    data = []
    for p in products:
        variants = []
        for v in p.variants.all():
            price = v.sale_price_pkr or v.price_pkr
            variants.append({
                "id": str(v.pk),
                "sku": v.sku,
                "size": v.size,
                "colour": v.colour,
                "colourHex": v.colour_hex,
                "stockOnHand": v.stock.on_hand,
                "reserved": v.stock.reserved,
                "pricePKR": float(price),
                "priceGBP": float(q2(price / rate * Decimal("1.02"))),
            })
        data.append({
            "id": str(p.pk),
            "slug": p.slug,
            "name": p.name,
            "category": p.category,
            "subCategory": p.sub_category,
            "description": p.description,
            "material": p.material,
            "heelHeight": p.heel_height or None,
            "dimensions": p.dimensions or None,
            "image": p.image,
            "imageAlt": p.image_alt,
            "isNewArrival": p.is_new_arrival,
            "isFeatured": p.is_featured,
            "createdAt": p.created_at.isoformat(),
            "variants": variants,
        })
    return JsonResponse(data, safe=False)


@csrf_exempt  # price preview only: it changes no data
@require_POST
def quote_view(request):
    try:
        body = json.loads(request.body)
        region = body.get("region", "PK")
        items = body.get("items", [])
        payment = body.get("paymentMethod", "card")
        if region not in ("PK", "UK") or payment not in ("card", "cod", "bank"):
            raise ValueError("Unknown region or payment method")
        for i in items:
            int(i["variantId"]), int(i["quantity"])
    except (ValueError, TypeError, KeyError):
        return JsonResponse({"errors": ["Invalid request."]}, status=400)

    rate_override = None
    if body.get("rateLock"):
        try:
            rate_override = read_rate_lock(body["rateLock"])
        except OrderError as e:
            return JsonResponse({"errors": [e.message]}, status=409)

    user = optional_user(request)
    result, _, _, rate = build_quote(user, region, items, body.get("promoCode", ""), payment, rate_override)
    free_at = DEFAULTS["delivery"][region][-1][0]
    remaining = max(Decimal("0"), free_at - result.goods_after)

    return JsonResponse({
        "currency": result.currency,
        "goodsFull": float(result.goods_full),
        "goodsSale": float(result.goods_sale),
        "bundle": float(result.bundle),
        "loyalty": float(result.loyalty),
        "promo": float(result.promo),
        "goodsAfter": float(result.goods_after),
        "delivery": float(result.delivery),
        "codFee": float(result.cod_fee),
        "total": float(result.total),
        "taxIncluded": float(result.tax_included),
        "amountToFreeDelivery": float(q2(remaining)),
        "rate": float(rate),
        "errors": result.errors,
    })


@csrf_exempt
@require_POST
def client_error_view(request):
    """The browser reports problems it could not show to the user (NFR6)."""
    from core.errors import log_error
    try:
        body = json.loads(request.body)
        log_error("Browser: " + str(body.get("message", ""))[:300], str(body.get("details", ""))[:2000])
    except (ValueError, TypeError):
        return JsonResponse({"ok": False}, status=400)
    return JsonResponse({"ok": True})
