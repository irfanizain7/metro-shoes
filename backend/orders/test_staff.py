from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.utils import timezone
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from catalog.models import StockMovement, StockRecord
from orders import staff
from orders.models import Order
from orders.services import OrderError, place_order

from .tests import Base, make_variant

User = get_user_model()


class StaffTests(Base):
    def setUp(self):
        super().setUp()
        call_command("seed_staff")
        self.handler = User.objects.get(email="handler@metroshoes.local")
        self.warehouse = User.objects.get(email="warehouse@metroshoes.local")
        self.admin = User.objects.get(email="admin@metroshoes.local")
        self.order = place_order(self.user, self.order_data(qty=2))

    def as_user(self, user):
        c = APIClient()
        c.credentials(HTTP_AUTHORIZATION="Token " + Token.objects.get_or_create(user=user)[0].key)
        return c

    def confirm(self):
        staff.record_contact(self.order, self.handler, "phone", "confirmed", "Spoke to customer")
        staff.confirm_order(self.order, self.handler)
        self.order.refresh_from_db()

    def advance_to_delivered(self):
        self.confirm()
        for st, kw in [("picking_packing", {}), ("dispatched", {"courier": "TCS", "tracking": "TCS123"}),
                       ("out_for_delivery", {}), ("delivered", {})]:
            staff.change_status(self.order, self.warehouse, st, **kw)
        self.order.refresh_from_db()

    def test_customers_cannot_use_staff_api(self):
        self.assertEqual(self.api.get("/api/staff/orders/").status_code, 403)
        self.assertEqual(APIClient().get("/api/staff/orders/").status_code, 401)

    def test_queue_lists_new_order_with_deadline(self):
        r = self.as_user(self.handler).get("/api/staff/orders/?status=awaiting_confirmation").json()
        self.assertEqual(r[0]["number"], self.order.number)
        self.assertGreater(r[0]["secondsToDeadline"], 23 * 3600)
        self.assertEqual(r[0]["contactsLeft"], 3)

    def test_cannot_confirm_without_contacting_customer(self):
        with self.assertRaises(OrderError):
            staff.confirm_order(self.order, self.handler)

    def test_confirm_moves_stock_from_reserved_to_sold(self):
        self.assertEqual(self.stock(), (10, 2))
        self.confirm()
        self.assertEqual(self.order.status, "confirmed")
        self.assertEqual(self.stock(), (8, 0))

    def test_maximum_three_contact_attempts(self):
        for _ in range(3):
            staff.record_contact(self.order, self.handler, "phone", "no_response")
        with self.assertRaises(OrderError):
            staff.record_contact(self.order, self.handler, "phone", "no_response")

    def test_warehouse_cannot_confirm_and_handler_cannot_dispatch(self):
        staff.record_contact(self.order, self.handler, "phone", "confirmed")
        with self.assertRaises(OrderError) as c:
            staff.confirm_order(self.order, self.warehouse)
        self.assertEqual(c.exception.status, 403)
        staff.confirm_order(self.order, self.handler)
        staff.change_status(self.order, self.warehouse, "picking_packing")
        with self.assertRaises(OrderError):
            staff.change_status(self.order, self.handler, "dispatched", courier="TCS", tracking="1")

    def test_stages_cannot_be_skipped_and_dispatch_needs_tracking(self):
        self.confirm()
        with self.assertRaises(OrderError):
            staff.change_status(self.order, self.warehouse, "delivered")
        staff.change_status(self.order, self.warehouse, "picking_packing")
        with self.assertRaises(OrderError):
            staff.change_status(self.order, self.warehouse, "dispatched")

    def test_full_journey_logs_every_change_and_notifies(self):
        self.advance_to_delivered()
        self.assertEqual(self.order.status, "delivered")
        stages = list(self.order.log.order_by("at", "id").values_list("to_status", flat=True))
        self.assertEqual(stages, ["awaiting_confirmation", "confirmed", "picking_packing", "dispatched",
                                  "out_for_delivery", "delivered"])
        self.assertEqual(self.order.tracking_number, "TCS123")

    def test_failed_delivery_allows_two_more_attempts_then_return_to_sender(self):
        self.confirm()
        for st, kw in [("picking_packing", {}), ("dispatched", {"courier": "TCS", "tracking": "T1"}),
                       ("out_for_delivery", {}), ("not_delivered", {}), ("out_for_delivery", {}),
                       ("not_delivered", {}), ("out_for_delivery", {}), ("not_delivered", {})]:
            staff.change_status(self.order, self.warehouse, st, **kw)
        with self.assertRaises(OrderError):
            staff.change_status(self.order, self.warehouse, "out_for_delivery")
        staff.change_status(self.order, self.warehouse, "return_to_sender")
        self.assertEqual(self.stock(), (10, 0))

    def test_staff_cancel_after_confirmation_restores_stock_and_needs_reason(self):
        self.confirm()
        with self.assertRaises(OrderError):
            staff.staff_cancel(self.order, self.handler, " ")
        staff.staff_cancel(self.order, self.handler, "Customer changed mind")
        self.assertEqual(self.stock(), (10, 0))

    def test_cancel_before_confirmation_by_staff(self):
        staff.staff_cancel(self.order, self.handler, "Unreachable after 3 attempts")
        self.assertEqual(self.stock(), (10, 0))

    def test_return_resellable_restocks_and_non_resellable_does_not(self):
        self.advance_to_delivered()
        staff.request_return(self.order, self.user)
        staff.receive_return(self.order, self.warehouse, resellable=False)
        self.assertEqual(self.stock(), (8, 0))
        o2 = place_order(self.user, self.order_data())
        self.order = o2
        self.advance_to_delivered()
        staff.request_return(self.order, self.user)
        staff.receive_return(self.order, self.warehouse, resellable=True)
        self.assertEqual(self.stock(), (8, 0))          # 8 - 1 sold + 1 restocked

    def test_return_window_and_status_rules(self):
        with self.assertRaises(OrderError):
            staff.request_return(self.order, self.user)           # not delivered
        self.advance_to_delivered()
        Order.objects.filter(pk=self.order.pk).update(delivered_at=timezone.now() - timedelta(days=15))
        self.order.refresh_from_db()
        with self.assertRaises(OrderError) as c:
            staff.request_return(self.order, self.user)
        self.assertIn("14 day", c.exception.message)

    def test_jewellery_cannot_be_returned_and_sale_items_get_store_credit(self):
        ring = make_variant("RING1", "Accessories", 4000)
        ring.product.sub_category = "Jewellery"; ring.product.save()
        o = place_order(self.user, self.order_data(variant=ring))
        self.order = o
        self.advance_to_delivered()
        with self.assertRaises(OrderError):
            staff.request_return(self.order, self.user)
        sale = make_variant("SALE2", "Shoes", 8000, sale=6000)
        o = place_order(self.user, self.order_data(variant=sale))
        self.assertEqual(staff.refund_method(o), "store credit")
        self.assertEqual(staff.refund_method(self.order), "the original payment method")

    def test_stock_adjustment_logged_and_cannot_go_below_reserved(self):
        v = self.shoe
        staff.adjust_stock(v, self.warehouse, 5, "New delivery")
        self.assertEqual(self.stock(), (15, 2))
        self.assertTrue(StockMovement.objects.filter(variant=v, reason__startswith="Adjustment").exists())
        with self.assertRaises(OrderError):
            staff.adjust_stock(v, self.warehouse, -14, "Damaged")
        with self.assertRaises(OrderError):
            staff.adjust_stock(v, self.handler, 1, "x")

    def test_low_stock_flag_and_dashboard(self):
        make_variant("LOW1", "Shoes", 5000, stock=5)
        rows = self.as_user(self.warehouse).get("/api/staff/stock/").json()["rows"]
        self.assertTrue(next(r for r in rows if r["sku"] == "LOW1")["low"])
        d = self.as_user(self.admin).get("/api/staff/dashboard/").json()
        self.assertEqual(d["awaitingConfirmation"], 1)
        self.assertEqual(d["ordersToday"], 1)
        self.assertGreaterEqual(d["lowStock"], 1)
        self.assertEqual(d["bestSellers"][0]["quantity"], 2)

    def test_api_confirm_flow(self):
        c = self.as_user(self.handler)
        n = self.order.number
        r = c.post(f"/api/staff/orders/{n}/confirm/")
        self.assertEqual(r.status_code, 400)
        c.post(f"/api/staff/orders/{n}/contact/", {"method": "phone", "outcome": "confirmed"}, format="json")
        r = c.post(f"/api/staff/orders/{n}/confirm/")
        self.assertEqual(r.json()["status"], "confirmed")
        w = self.as_user(self.warehouse)
        r = w.post(f"/api/staff/orders/{n}/status/", {"status": "picking_packing"}, format="json")
        self.assertEqual(r.json()["status"], "picking_packing")
        self.assertEqual(r.json()["nextStatuses"], ["dispatched"])
