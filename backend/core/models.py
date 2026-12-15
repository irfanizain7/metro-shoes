from django.db import models


class Setting(models.Model):
    exchange_rate = models.DecimalField(max_digits=10, decimal_places=4, default=375)
    rate_updated_at = models.DateTimeField(auto_now=True)
    low_stock_threshold = models.PositiveIntegerField(default=5)

    def __str__(self):
        return "Store settings"


class ErrorLog(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    message = models.TextField()
    details = models.TextField(blank=True)