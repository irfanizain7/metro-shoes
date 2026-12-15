"""Error handling and logging (NFR5-NFR8).

Unhandled errors are written to the database (ErrorLog). If the database itself
is unavailable, the details are appended to backend/error.log instead, so
diagnostic data is never lost.
"""
import traceback
from datetime import datetime
from pathlib import Path

from django.http import JsonResponse
from rest_framework.response import Response
from rest_framework.views import exception_handler

FALLBACK_FILE = Path(__file__).resolve().parents[1] / "error.log"
USER_MESSAGE = "Something went wrong on our side. Your bag has been kept, please try again."


def log_error(message, details=""):
    try:
        from .models import ErrorLog
        ErrorLog.objects.create(message=str(message)[:2000], details=str(details)[:8000])
    except Exception:  # database unavailable: fall back to the local file system
        stamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        with FALLBACK_FILE.open("a", encoding="utf-8") as f:
            f.write(f"[{stamp}] {message}\n{details}\n{'-' * 60}\n")


def api_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:                       # an unexpected error, not a normal 4xx
        log_error(repr(exc), traceback.format_exc())
        return Response({"error": USER_MESSAGE}, status=500)
    return response


class ErrorLogMiddleware:
    """Catches unexpected errors in plain Django views such as /api/products/."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        return self.get_response(request)

    def process_exception(self, request, exception):
        if not request.path.startswith("/api/"):
            return None
        log_error(f"{request.method} {request.path}: {exception!r}", traceback.format_exc())
        return JsonResponse({"error": USER_MESSAGE}, status=500)
