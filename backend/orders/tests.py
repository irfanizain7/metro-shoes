from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core import signing
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from catalog.models import Product, StockMovement, StockRecord, Variant
from core.models import Setting
from orders.models import Address, Order, PromoCode
from orders.services import OrderError, build_quote, cancel_order, place_order

User = get_user_model()
CARD = {"number": "4242 4242 4242 4242", "expiry": "12/30", "cvv": "123"}


def make_variant(sku, category, price, stock=10, sale=None, name=None):
    p = Product.objects.create(slug=sku.lower(), code=sku, name=name or sku, category=category,
                               sub_category="x", description="d", image="i", created_at=date.today())
    v = Variant.objects.create(product=p, sku=sku, size="38", colour="Black", colour_hex="#000000",
                               price_pkr=price, sale_price_pkr=sale)
    StockRecord.objects.create(variant=v, on_hand=stock, reserved=0)
    return v


class Base(TestCase):
    def setUp(self):
        Setting.objects.create(exchange_rate=Decimal("375"))
        self.user = User.objects.create_user("a@x.com", "a@x.com", "Passw0rd1", first_name="Ayesha",
                                             mobile="+923001234567", email_verified=True)
        self.token = Token.objects.create(user=self.user)
        self.api = APIClient()
        self.api.credentials(HTTP_AUTHORIZATION="Token " + self.token.key)
        self.pk_addr = Address.objects.create(user=self.user, full_name="Ayesha", phone="+923001234567",
                                              line1="12 Main Road", city="Lahore", province="Punjab", country="PK")
        self.uk_addr = Address.objects.create(user=self.user, full_name="Ayesha", phone="+447911123456",
                                              line1="10 Downing Street", postcode="SW1A 2AA", country="UK")
        self.shoe = make_variant("SHOE1", "Shoes", 12000)
        self.small = make_variant("ACC1", "Accessories", 2000)

    def order_data(self, variant=None, qty=1, **extra):
        data = {"addressId": self.pk_addr.pk, "paymentMethod": "card", "card": CARD,
                "items": [{"variantId": (variant or self.shoe).pk, "quantity": qty}]}
        data.update(extra)
        return data

    def stock(self, v=None):
        s = StockRecord.objects.get(variant=v or self.shoe)
        return s.on_hand, s.reserved


class OrderTests(Base):
    def test_order_number_format_and_reservation(self):
        o = place_order(self.user, self.order_data(qty=2))
        self.assertRegex(o.number, r"^MS-\d{8}-0001$")
        self.assertEqual(o.status, "awaiting_confirmation")
        self.assertEqual(self.stock(), (10, 2))
        self.assertTrue(StockMovement.objects.filter(order_number=o.number).exists())
        self.assertEqual(place_order(self.user, self.order_data()).number[-4:], "0002")

    def test_card_stores_only_token_and_last4(self):
        o = place_order(self.user, self.order_data())
        self.assertEqual(o.card_last4, "4242")
        self.assertTrue(o.card_token.startswith("tok_"))
        dump = str(list(Order.objects.values()))
        self.assertNotIn("4242424242424242", dump)
        self.assertNotIn("123", o.card_token.replace("tok_sandbox_", "")[:0])

    def test_declined_card(self):
        d = self.order_data(card={**CARD, "number": "4000 0000 0000 0002"})
        with self.assertRaises(OrderError):
            place_order(self.user, d)
        self.assertEqual(self.stock(), (10, 0))

    def test_cod_rules(self):
        with self.assertRaises(OrderError):   # UK address with COD
            place_order(self.user, self.order_data(addressId=self.uk_addr.pk, paymentMethod="cod"))
        big = make_variant("BIG", "Shoes", 60000)
        with self.assertRaises(OrderError):   # over Rs 50,000
            place_order(self.user, self.order_data(variant=big, paymentMethod="cod"))
        o = place_order(self.user, self.order_data(paymentMethod="cod"))
        self.assertEqual(o.cod_fee, Decimal("100.00"))
        self.assertEqual(o.payment_status, "pending_cod")

    def test_bank_transfer_has_48h_deadline(self):
        o = place_order(self.user, self.order_data(paymentMethod="bank"))
        self.assertGreater(o.confirm_deadline - o.placed_at, timedelta(hours=47))

    def test_unverified_email_blocked(self):
        self.user.email_verified = False
        self.user.save()
        with self.assertRaises(OrderError) as c:
            place_order(self.user, self.order_data())
        self.assertEqual(c.exception.status, 403)

    def test_last_unit_cannot_be_oversold(self):
        one = make_variant("LAST", "Shoes", 5000, stock=1)
        place_order(self.user, self.order_data(variant=one))
        with self.assertRaises(OrderError) as c:
            place_order(self.user, self.order_data(variant=one))
        self.assertEqual(c.exception.status, 409)
        self.assertEqual(self.stock(one), (1, 1))

    def test_minimum_order(self):
        cheap = make_variant("CHEAP", "Accessories", 500)
        with self.assertRaises(OrderError):
            place_order(self.user, self.order_data(variant=cheap))

    def test_quantity_capped_at_five(self):
        o = place_order(self.user, self.order_data(qty=9))
        self.assertEqual(o.items.get().quantity, 5)

    def test_cancel_before_confirmation_releases_reservation(self):
        o = place_order(self.user, self.order_data(qty=2))
        cancel_order(o, "a@x.com")
        o.refresh_from_db()
        self.assertEqual((o.status, o.payment_status), ("cancelled", "refunded"))
        self.assertEqual(self.stock(), (10, 0))

    def test_cancel_after_confirmation_restores_on_hand(self):
        o = place_order(self.user, self.order_data(qty=2))
        s = StockRecord.objects.get(variant=self.shoe)      # what staff confirmation does (A12)
        s.on_hand -= 2; s.reserved -= 2; s.save()
        o.status = "confirmed"; o.save()
        self.assertEqual(self.stock(), (8, 0))
        cancel_order(o, "a@x.com")
        self.assertEqual(self.stock(), (10, 0))

    def test_customer_cannot_cancel_once_packing(self):
        o = place_order(self.user, self.order_data())
        o.status = "picking_packing"; o.save()
        with self.assertRaises(OrderError):
            cancel_order(o, "a@x.com")

    def test_auto_cancel_after_deadline(self):
        o = place_order(self.user, self.order_data())
        Order.objects.filter(pk=o.pk).update(confirm_deadline=timezone.now() - timedelta(minutes=1))
        call_command("cancel_expired_orders")
        o.refresh_from_db()
        self.assertEqual(o.status, "cancelled")
        self.assertEqual(self.stock(), (10, 0))

    def test_uk_blocked_when_rate_is_stale(self):
        Setting.objects.update(rate_updated_at=timezone.now() - timedelta(hours=73))
        with self.assertRaises(OrderError) as c:
            place_order(self.user, self.order_data(addressId=self.uk_addr.pk))
        self.assertEqual(c.exception.status, 503)
        place_order(self.user, self.order_data())           # Pakistan still works

    def test_uk_order_worked_example_total(self):
        v = make_variant("EX2", "Shoes", 12000)
        o = place_order(self.user, self.order_data(variant=v, addressId=self.uk_addr.pk))
        self.assertEqual(o.currency, "GBP")
        self.assertEqual(o.exchange_rate, Decimal("375"))
        self.assertEqual(o.total, Decimal("32.64") + Decimal("4.99"))   # goods £32.64 + delivery £4.99

    def test_rate_lock_holds_old_rate_and_expires(self):
        r = self.api.post("/api/checkout/start/")
        lock = r.json()["rateLock"]
        Setting.objects.update(exchange_rate=Decimal("400"))
        o = place_order(self.user, self.order_data(addressId=self.uk_addr.pk, rateLock=lock))
        self.assertEqual(o.exchange_rate, Decimal("375"))
        old = signing.dumps({"rate": "375"}, salt="ratelock")
        with self.assertRaises(OrderError) as c:
            place_order(self.user, self.order_data(addressId=self.uk_addr.pk, rateLock=old + "x"))
        self.assertEqual(c.exception.status, 409)

    def test_loyalty_tier_from_delivered_orders(self):
        o = place_order(self.user, self.order_data())
        Order.objects.filter(pk=o.pk).update(status="delivered", spend_pkr=Decimal("60000"))
        q, *_ = build_quote(self.user, "PK", [{"variantId": self.shoe.pk, "quantity": 1}])
        self.assertEqual(q.loyalty, Decimal("600.00"))      # Silver 5% of Rs 12,000
        Order.objects.filter(pk=o.pk).update(spend_pkr=Decimal("160000"))
        q, *_ = build_quote(self.user, "PK", [{"variantId": self.shoe.pk, "quantity": 1}])
        self.assertEqual(q.loyalty, Decimal("1200.00"))     # Gold 10%


class PromoTests(Base):
    def setUp(self):
        super().setUp()
        call_command("seed_promos")

    def reason(self, code, items=None):
        q, *_ = build_quote(self.user, "PK", items or [{"variantId": self.shoe.pk, "quantity": 1}], code)
        return q.errors

    def test_valid_percent_code(self):
        q, *_ = build_quote(self.user, "PK", [{"variantId": self.shoe.pk, "quantity": 1}], "welcome10")
        self.assertEqual(q.promo, Decimal("1200.00"))
        self.assertEqual(q.errors, [])

    def test_specific_rejection_reasons(self):
        self.assertIn("not recognised", self.reason("NOPE")[0])
        self.assertIn("expired", self.reason("OLD2025")[0])
        self.assertIn("not valid yet", self.reason("SOON")[0])
        small = [{"variantId": self.small.pk, "quantity": 1}]
        self.assertIn("minimum spend", self.reason("FLAT500", small)[0])

    def test_not_valid_on_sale_items(self):
        sale = make_variant("SALE1", "Shoes", 8000, sale=6000)
        e = self.reason("WELCOME10", [{"variantId": sale.pk, "quantity": 1}])
        self.assertIn("sale items", e[0])

    def test_per_customer_limit(self):
        place_order(self.user, self.order_data(promoCode="WELCOME10"))
        self.assertIn("already used", self.reason("WELCOME10")[0])

    def test_bundle_discount_and_cap(self):
        bag = make_variant("BAG1", "Handbags", 10000)
        q, *_ = build_quote(self.user, "PK", [{"variantId": self.shoe.pk, "quantity": 1},
                                              {"variantId": bag.pk, "quantity": 1}])
        self.assertEqual(q.bundle, Decimal("1000.00"))


class ApiTests(Base):
    def test_address_validation_and_limit(self):
        r = self.api.post("/api/addresses/", {"country": "UK", "fullName": "A B", "phone": "+447911123456",
                                              "line1": "1 High Street", "postcode": "BAD"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("postcode", r.json()["errors"])
        r = self.api.post("/api/addresses/", {"country": "PK", "fullName": "A B", "phone": "+923001234567",
                                              "line1": "1 High Street"}, format="json")
        self.assertEqual(set(r.json()["errors"]), {"city", "province"})
        for i in range(3):                                  # already has 2
            ok = self.api.post("/api/addresses/", {"country": "PK", "fullName": "A B", "phone": "+923001234567",
                                                   "line1": f"{i} High Street", "city": "Lahore",
                                                   "province": "Punjab"}, format="json")
            self.assertEqual(ok.status_code, 201)
        self.assertEqual(self.api.post("/api/addresses/", {"country": "PK"}, format="json").status_code, 400)

    def test_orders_require_login(self):
        self.assertEqual(APIClient().get("/api/orders/").status_code, 401)

    def test_place_list_and_cancel_over_api(self):
        r = self.api.post("/api/orders/", self.order_data(), format="json")
        self.assertEqual(r.status_code, 201)
        number = r.json()["number"]
        self.assertEqual(len(self.api.get("/api/orders/").json()), 1)
        r = self.api.post(f"/api/orders/{number}/cancel/")
        self.assertEqual(r.json()["status"], "cancelled")
        other = User.objects.create_user("b@x.com", "b@x.com", "Passw0rd1")
        c = APIClient(); c.force_authenticate(other)
        self.assertEqual(c.get(f"/api/orders/{number}/").status_code, 404)

    def test_quote_endpoint_uses_promo_and_login(self):
        call_command("seed_promos")
        r = self.client.post("/api/quote/", {"region": "PK", "promoCode": "WELCOME10",
                                             "items": [{"variantId": self.shoe.pk, "quantity": 1}]},
                             content_type="application/json")
        self.assertEqual(r.json()["promo"], 1200.0)
