from django.core.management.base import BaseCommand
from django.utils import timezone

from orders.models import Order
from orders.services import cancel_order


class Command(BaseCommand):
    help = "Cancels orders not confirmed in time: 24h, or 48h for bank transfer (A10)."

    def handle(self, *args, **options):
        due = Order.objects.filter(status="awaiting_confirmation", confirm_deadline__lt=timezone.now())
        n = 0
        for order in due:
            cancel_order(order, "system", by_customer=False,
                         note="Automatically cancelled: not confirmed in time")
            n += 1
        self.stdout.write(f"Cancelled {n} expired order(s).")
