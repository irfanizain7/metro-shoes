import json
from decimal import Decimal

from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from core.models import Setting
from core.pricing import DEFAULTS, Line, q2, quote
from .models import Product, Variant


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
        if region not in ("PK", "UK"):
            raise ValueError("Unknown region")
        ids = [int(i["variantId"]) for i in items]
    except (ValueError, TypeError, KeyError):
        return JsonResponse({"errors": ["Invalid request."]}, status=400)

    setting = Setting.objects.first()
    rate = setting.exchange_rate if setting else Decimal("375")

    variants = {
        v.pk: v for v in Variant.objects.filter(pk__in=ids).select_related("product")
    }
    lines = []
    for i in items:
        v = variants.get(int(i["variantId"]))
        if v is None:
            continue
        qty = max(1, min(int(i["quantity"]), 5))  # A5: max 5 per variant
        lines.append(Line(v.product.category, v.price_pkr, qty, v.sale_price_pkr))

    result = quote(lines, region, rate)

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
        "errors": result.errors,
    })
