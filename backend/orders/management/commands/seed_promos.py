from datetime import date, timedelta

from django.core.management.base import BaseCommand

from orders.models import PromoCode


class Command(BaseCommand):
    help = "Creates demo promo codes."

    def handle(self, *args, **options):
        today = date.today()
        demo = [
            ("WELCOME10", "percent", 10, today - timedelta(days=30), today + timedelta(days=365), 0, None, 1),
            ("FLAT500", "fixed", 500, today - timedelta(days=30), today + timedelta(days=365), 3000, None, None),
            ("OLD2025", "percent", 15, date(2025, 1, 1), date(2025, 12, 31), 0, None, None),
            ("SOON", "percent", 20, today + timedelta(days=30), today + timedelta(days=60), 0, None, None),
        ]
        for code, kind, value, start, end, min_spend, total, per in demo:
            PromoCode.objects.update_or_create(code=code, defaults=dict(
                kind=kind, value=value, start_date=start, end_date=end,
                min_spend_pkr=min_spend, total_limit=total, per_customer_limit=per, active=True))
        self.stdout.write("Promo codes ready: WELCOME10, FLAT500, OLD2025 (expired), SOON (not valid yet).")
