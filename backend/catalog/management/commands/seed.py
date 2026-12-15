import json
from pathlib import Path

from django.core.management.base import BaseCommand
from django.db import transaction

from catalog.models import Product, StockMovement, StockRecord, Variant
from core.models import Setting


class Command(BaseCommand):
    help = "Load the Metro Shoes sample catalogue into the database."

    @transaction.atomic
    def handle(self, *args, **options):
        path = Path(__file__).resolve().parents[2] / "seed_data.json"
        data = json.loads(path.read_text(encoding="utf-8"))
        Setting.objects.get_or_create(pk=1)

        for p in data:
            product, _ = Product.objects.update_or_create(
                slug=p["slug"],
                defaults=dict(
                    code=p["code"], name=p["name"], category=p["category"],
                    sub_category=p["subCategory"], description=p["description"],
                    material=p["material"], heel_height=p["heelHeight"],
                    dimensions=p["dimensions"], image=p["image"],
                    image_alt=p["imageAlt"], is_new_arrival=p["isNewArrival"],
                    is_featured=p["isFeatured"], created_at=p["createdAt"],
                ),
            )
            for v in p["variants"]:
                variant, _ = Variant.objects.update_or_create(
                    sku=v["sku"],
                    defaults=dict(
                        product=product, size=v["size"], colour=v["colour"],
                        colour_hex=v["colourHex"], price_pkr=v["pricePKR"],
                    ),
                )
                stock, created = StockRecord.objects.get_or_create(
                    variant=variant,
                    defaults=dict(on_hand=v["stockOnHand"], reserved=v["reserved"]),
                )
                if created:
                    StockMovement.objects.create(
                        variant=variant, quantity=v["stockOnHand"],
                        reason="Opening stock (seed)",
                    )

        self.stdout.write(self.style.SUCCESS(
            f"Loaded {Product.objects.count()} products and "
            f"{Variant.objects.count()} variants."))
