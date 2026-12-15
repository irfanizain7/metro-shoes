from django.conf import settings
from django.db import models

COUNTRIES = [("PK", "Pakistan"), ("UK", "United Kingdom")]

STATUSES = [
    ("awaiting_confirmation", "Awaiting confirmation"),
    ("confirmed", "Confirmed"),
    ("picking_packing", "Picking / Packing"),
    ("dispatched", "Dispatched"),
    ("out_for_delivery", "Out for delivery"),
    ("not_delivered", "Not delivered"),
    ("delivered", "Delivered"),
    ("cancelled", "Cancelled"),
    ("return_to_sender", "Return to sender"),
    ("return_requested", "Return requested"),
    ("return_received", "Return received"),
    ("refunded", "Refunded"),
]


class Address(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="addresses", on_delete=models.CASCADE)
    full_name = models.CharField(max_length=100)
    phone = models.CharField(max_length=15)
    line1 = models.CharField(max_length=200)
    line2 = models.CharField(max_length=200, blank=True)
    city = models.CharField(max_length=80, blank=True)
    province = models.CharField(max_length=60, blank=True)
    postcode = models.CharField(max_length=10, blank=True)
    country = models.CharField(max_length=2, choices=COUNTRIES)

    def __str__(self):
        return f"{self.full_name}, {self.line1}"


class PromoCode(models.Model):
    code = models.CharField(max_length=30, unique=True)
    kind = models.CharField(max_length=7, choices=[("percent", "Percentage"), ("fixed", "Fixed amount (PKR)")])
    value = models.DecimalField(max_digits=10, decimal_places=2)
    start_date = models.DateField()
    end_date = models.DateField()
    min_spend_pkr = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total_limit = models.PositiveIntegerField(null=True, blank=True)
    per_customer_limit = models.PositiveIntegerField(null=True, blank=True)
    active = models.BooleanField(default=True)

    def __str__(self):
        return self.code


class Order(models.Model):
    number = models.CharField(max_length=20, unique=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="orders", on_delete=models.PROTECT)
    region = models.CharField(max_length=2, choices=COUNTRIES)
    currency = models.CharField(max_length=3)
    status = models.CharField(max_length=24, choices=STATUSES, default="awaiting_confirmation")
    payment_method = models.CharField(
        max_length=4, choices=[("card", "Card"), ("cod", "Cash on delivery"), ("bank", "Bank transfer")]
    )
    payment_status = models.CharField(max_length=20, default="pending")
    card_token = models.CharField(max_length=40, blank=True)  # gateway token only
    card_last4 = models.CharField(max_length=4, blank=True)   # never the full number or CVV
    address = models.JSONField()                              # snapshot taken at order time
    exchange_rate = models.DecimalField(max_digits=10, decimal_places=4)
    promo_code = models.CharField(max_length=30, blank=True)
    goods_full = models.DecimalField(max_digits=12, decimal_places=2)
    goods_sale = models.DecimalField(max_digits=12, decimal_places=2)
    bundle = models.DecimalField(max_digits=12, decimal_places=2)
    loyalty = models.DecimalField(max_digits=12, decimal_places=2)
    promo = models.DecimalField(max_digits=12, decimal_places=2)
    goods_after = models.DecimalField(max_digits=12, decimal_places=2)
    delivery = models.DecimalField(max_digits=12, decimal_places=2)
    cod_fee = models.DecimalField(max_digits=12, decimal_places=2)
    total = models.DecimalField(max_digits=12, decimal_places=2)
    tax_included = models.DecimalField(max_digits=12, decimal_places=2)
    spend_pkr = models.DecimalField(max_digits=12, decimal_places=2)  # feeds loyalty tiers
    placed_at = models.DateTimeField(auto_now_add=True)
    confirm_deadline = models.DateTimeField()
    courier = models.CharField(max_length=60, blank=True)
    tracking_number = models.CharField(max_length=60, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-placed_at"]

    def __str__(self):
        return self.number


class OrderItem(models.Model):
    order = models.ForeignKey(Order, related_name="items", on_delete=models.CASCADE)
    variant = models.ForeignKey("catalog.Variant", on_delete=models.PROTECT)
    sku = models.CharField(max_length=40)
    name = models.CharField(max_length=120)
    category = models.CharField(max_length=20)
    colour = models.CharField(max_length=30)
    size = models.CharField(max_length=10)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    on_sale = models.BooleanField(default=False)
    quantity = models.PositiveIntegerField()
    line_total = models.DecimalField(max_digits=12, decimal_places=2)


class OrderStatusLog(models.Model):
    order = models.ForeignKey(Order, related_name="log", on_delete=models.CASCADE)
    from_status = models.CharField(max_length=24, blank=True)
    to_status = models.CharField(max_length=24)
    changed_by = models.CharField(max_length=80, default="system")
    note = models.CharField(max_length=200, blank=True)
    at = models.DateTimeField(auto_now_add=True)


class ContactAttempt(models.Model):
    order = models.ForeignKey(Order, related_name="contacts", on_delete=models.CASCADE)
    method = models.CharField(max_length=10, choices=[("phone", "Phone"), ("email", "Email"), ("sms", "SMS")])
    outcome = models.CharField(
        max_length=20,
        choices=[("confirmed", "Confirmed"), ("amended", "Amended"),
                 ("cancelled", "Cancelled by customer"), ("no_response", "No response")],
    )
    notes = models.CharField(max_length=300, blank=True)
    recorded_by = models.CharField(max_length=80, default="system")
    at = models.DateTimeField(auto_now_add=True)
