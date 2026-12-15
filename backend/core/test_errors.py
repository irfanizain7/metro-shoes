from unittest import mock

from django.test import TestCase, override_settings

from core import errors
from core.models import ErrorLog


class ErrorLoggingTests(TestCase):
    def test_unexpected_error_is_logged_and_user_sees_friendly_message(self):
        with mock.patch("catalog.views.Setting.objects") as m:
            m.first.side_effect = RuntimeError("boom")
            r = self.client.get("/api/products/")
        self.assertEqual(r.status_code, 500)
        self.assertIn("Your bag has been kept", r.json()["error"])
        self.assertTrue(ErrorLog.objects.filter(message__contains="boom").exists())

    def test_falls_back_to_file_when_database_is_down(self):
        tmp = errors.FALLBACK_FILE.with_name("error_test.log")
        with mock.patch.object(errors, "FALLBACK_FILE", tmp), \
                mock.patch("core.models.ErrorLog.objects") as m:
            m.create.side_effect = RuntimeError("db down")
            errors.log_error("disk fallback test", "details")
        try:
            self.assertIn("disk fallback test", tmp.read_text())
        finally:
            tmp.unlink(missing_ok=True)

    def test_browser_can_report_errors(self):
        r = self.client.post("/api/log-error/", {"message": "fetch failed"}, content_type="application/json")
        self.assertEqual(r.status_code, 200)
        self.assertTrue(ErrorLog.objects.filter(message__contains="fetch failed").exists())
