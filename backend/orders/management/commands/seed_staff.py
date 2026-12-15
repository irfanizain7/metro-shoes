from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

User = get_user_model()
PASSWORD = "Staff1234"

STAFF = [
    ("handler@metroshoes.local", "Hina Handler", "handler", "+923001110001"),
    ("warehouse@metroshoes.local", "Wasim Warehouse", "warehouse", "+923001110002"),
    ("admin@metroshoes.local", "Adnan Admin", "admin", "+923001110003"),
]


class Command(BaseCommand):
    help = "Creates one demo staff account per role (A14)."

    def handle(self, *args, **options):
        for email, name, role, mobile in STAFF:
            user, _ = User.objects.get_or_create(email=email, defaults={"username": email})
            user.first_name, user.role, user.mobile = name, role, mobile
            user.email_verified = True
            user.set_password(PASSWORD)
            user.save()
            self.stdout.write(f"{role:10} {email}")
        self.stdout.write(f"Password for all three: {PASSWORD}")
