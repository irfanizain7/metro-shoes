from decimal import Decimal
from django.http import JsonResponse

from core.models import Setting
from core.pricing import q2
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