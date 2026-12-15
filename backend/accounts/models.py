from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    ROLES = [
        ("customer", "Customer"),
        ("handler", "Order Handler"),
        ("warehouse", "Warehouse / Dispatch"),
        ("admin", "Administrator"),
    ]
    email = models.EmailField(unique=True)
    mobile = models.CharField(max_length=15, blank=True)
    region = models.CharField(
        max_length=2,
        choices=[("PK", "Pakistan"), ("UK", "United Kingdom")],
        default="PK",
    )
    role = models.CharField(max_length=10, choices=ROLES, default="customer")
    email_verified = models.BooleanField(default=False)
    failed_logins = models.PositiveSmallIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)