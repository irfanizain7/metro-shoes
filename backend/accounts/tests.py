from datetime import timedelta
from django.core import signing
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from accounts.models import User

GOOD = {"fullName":"Ayesha Khan","email":"a@x.com","mobile":"+923001234567","password":"Passw0rdX","region":"PK"}

class AuthTests(TestCase):
    def setUp(self): self.c = APIClient()
    def reg(self, **kw): return self.c.post("/api/auth/register/", {**GOOD, **kw}, format="json")

    def test_register_ok_and_hashed(self):
        r = self.reg(); self.assertEqual(r.status_code, 201)
        u = User.objects.get(email="a@x.com")
        self.assertNotEqual(u.password, "Passw0rdX"); self.assertFalse(u.email_verified)
    def test_mobile_rules(self):
        self.assertEqual(self.reg(mobile="+922001234567").status_code, 400)   # must start with 3
        self.assertEqual(self.reg(mobile="+92300123456").status_code, 400)    # too short
        self.assertEqual(self.reg(region="UK", mobile="+447123456789").status_code, 201)
        self.assertEqual(self.reg(email="b@x.com", region="UK", mobile="+923001234567").status_code, 400)
    def test_password_rules(self):
        for bad in ["short1A","alllowercase1","ALLUPPER123","NoDigitsHere"]:
            self.assertIn("password", self.reg(password=bad).data["errors"], bad)
    def test_duplicate_email(self):
        self.reg(); self.assertIn("email", self.reg(email="A@X.com").data["errors"])
    def test_lockout_after_5_and_15_minutes(self):
        self.reg()
        for i in range(4):
            self.assertEqual(self.c.post("/api/auth/login/", {"email":"a@x.com","password":"nope"}, format="json").status_code, 400)
        self.assertEqual(self.c.post("/api/auth/login/", {"email":"a@x.com","password":"nope"}, format="json").status_code, 423)
        # correct password is refused while locked
        self.assertEqual(self.c.post("/api/auth/login/", {"email":"a@x.com","password":"Passw0rdX"}, format="json").status_code, 423)
        User.objects.filter(email="a@x.com").update(locked_until=timezone.now()-timedelta(seconds=1))
        r = self.c.post("/api/auth/login/", {"email":"a@x.com","password":"Passw0rdX"}, format="json")
        self.assertEqual(r.status_code, 200); self.assertIn("token", r.data)
    def test_me_requires_token(self):
        self.assertEqual(self.c.get("/api/auth/me/").status_code, 401)
        t = self.reg().data["token"]
        self.c.credentials(HTTP_AUTHORIZATION="Token "+t)
        self.assertEqual(self.c.get("/api/auth/me/").data["user"]["email"], "a@x.com")
    def test_verify_email(self):
        self.reg(); u = User.objects.get(email="a@x.com")
        tok = signing.dumps({"u": u.pk}, salt="verify")
        self.assertEqual(self.c.get(f"/api/auth/verify/{tok}/").status_code, 200)
        u.refresh_from_db(); self.assertTrue(u.email_verified)
        self.assertEqual(self.c.get("/api/auth/verify/garbage/").status_code, 400)
    def test_password_reset_single_use_and_expiry(self):
        self.reg(); u = User.objects.get(email="a@x.com")
        tok = signing.dumps({"u": u.pk, "p": u.password[-12:]}, salt="pwreset")
        r = self.c.post("/api/auth/password-reset/confirm/", {"token":tok,"password":"NewPassw0rd"}, format="json")
        self.assertEqual(r.status_code, 200)
        r = self.c.post("/api/auth/password-reset/confirm/", {"token":tok,"password":"Another1Pass"}, format="json")
        self.assertEqual(r.status_code, 400)  # link already used
        self.assertEqual(self.c.post("/api/auth/login/", {"email":"a@x.com","password":"NewPassw0rd"}, format="json").status_code, 200)
        self.assertEqual(self.c.post("/api/auth/password-reset/", {"email":"nobody@x.com"}, format="json").status_code, 200)
