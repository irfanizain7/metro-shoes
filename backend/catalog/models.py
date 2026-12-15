from django.db import models
from django.core.validators import MinValueValidator


class Product(models.Model):
    CATEGORIES = [("Shoes", "Shoes"), ("Handbags", "Handbags"), ("Accessories", "Accessories")]
    slug = models.SlugField(unique=True)
    code = models.CharField(max_length=30, unique=True)
    name = models.CharField(max_length=120)
    category = models.CharField(max_length=20, choices=CATEGORIES)
    sub_category = models.CharField(max_length=40)
    description = models.TextField()
    material = models.CharField(max_length=80, blank=True)
    heel_height = models.CharField(max_length=40, blank=True)
    dimensions = models.CharField(max_length=60, blank=True)
    image = models.CharField(max_length=255)
    image_alt = models.CharField(max_length=255, blank=True)
    is_new_arrival = models.BooleanField(default=False)
    is_featured = models.BooleanField(default=False)
    status = models.CharField(max_length=12, default="active")
    created_at = models.DateField()

    def __str__(self):
        return self.name


class Variant(models.Model):
    product = models.ForeignKey(Product, related_name="variants", on_delete=models.CASCADE)
    sku = models.CharField(max_length=40, unique=True)
    size = models.CharField(max_length=10)
    colour = models.CharField(max_length=30)
    colour_hex = models.CharField(max_length=7)
    price_pkr = models.DecimalField(max_digits=12, decimal_places=2)
    sale_price_pkr = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)

    def __str__(self):
        return self.sku


class StockRecord(models.Model):
    variant = models.OneToOneField(Variant, related_name="stock", on_delete=models.CASCADE)
    on_hand = models.IntegerField(validators=[MinValueValidator(0)])
    reserved = models.IntegerField(default=0, validators=[MinValueValidator(0)])

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=models.Q(on_hand__gte=0, reserved__gte=0),
                name="stock_non_negative",
            )
        ]


class StockMovement(models.Model):
    variant = models.ForeignKey(Variant, on_delete=models.PROTECT)
    quantity = models.IntegerField()
    reason = models.CharField(max_length=60)
    order_number = models.CharField(max_length=20, blank=True)
    user = models.CharField(max_length=60, default="system")
    created_at = models.DateTimeField(auto_now_add=True)