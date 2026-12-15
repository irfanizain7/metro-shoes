import math
import re
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core import signing
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.http import HttpResponse
from django.utils import timezone
from rest_framework.authentication import TokenAuthentication
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from core.notify import notify

User = get_user_model()

MOBILE_RE = {"PK": re.compile(r"^\+923\d{9}$"), "UK": re.compile(r"^\+447\d{9}$")}
MOBILE_MSG = {
    "PK": "Pakistan mobile numbers must be +92 followed by 10 digits starting with 3.",
    "UK": "UK mobile numbers must be +44 followed by 10 digits starting with 7.",
}
MAX_FAILED = 5          # A2: lock after 5 failed attempts
LOCK_MINUTES = 15       # A2: for 15 minutes
RESET_SECONDS = 30 * 60  # A2: reset links expire after 30 minutes
VERIFY_SECONDS = 48 * 3600
SITE_URL = "http://localhost:3000"
API_URL = "http://localhost:8000"


def user_payload(user):
    return {
        "id": user.pk,
        "fullName": user.first_name,
        "email": user.email,
        "mobile": user.mobile,
        "region": user.region,
        "role": user.role,
        "emailVerified": user.email_verified,
    }


def password_errors(password):
    if len(password) < 8 or not re.search(r"[a-z]", password) \
            or not re.search(r"[A-Z]", password) or not re.search(r"\d", password):
        return "Password must be at least 8 characters with an upper case letter, a lower case letter and a number."
    return None


def send_verification(user):
    token = signing.dumps({"u": user.pk}, salt="verify")
    notify(user.email, "Verify your Metro Shoes email",
           f"Hello {user.first_name}, confirm your email: {API_URL}/api/auth/verify/{token}/")


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def register(request):
    d = request.data
    name = (d.get("fullName") or "").strip()
    email = (d.get("email") or "").strip().lower()
    mobile = (d.get("mobile") or "").replace(" ", "")
    region = d.get("region")
    password = d.get("password") or ""
    errors = {}

    if len(name) < 2:
        errors["fullName"] = "Enter your full name."
    try:
        validate_email(email)
        if User.objects.filter(email__iexact=email).exists():
            errors["email"] = "An account with this email already exists."
    except ValidationError:
        errors["email"] = "Enter a valid email address."
    if region not in MOBILE_RE:
        errors["region"] = "Choose Pakistan or United Kingdom."
    elif not MOBILE_RE[region].match(mobile):
        errors["mobile"] = MOBILE_MSG[region]
    pw_error = password_errors(password)
    if pw_error:
        errors["password"] = pw_error
    if errors:
        return Response({"errors": errors}, status=400)

    user = User.objects.create_user(
        username=email, email=email, password=password,
        first_name=name, mobile=mobile, region=region,
    )
    send_verification(user)
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "user": user_payload(user)}, status=201)


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def login(request):
    email = (request.data.get("email") or "").strip().lower()
    password = request.data.get("password") or ""
    bad = Response({"error": "Incorrect email or password."}, status=400)

    user = User.objects.filter(email__iexact=email).first()
    if user is None:
        return bad

    now = timezone.now()
    if user.locked_until and user.locked_until > now:
        mins = math.ceil((user.locked_until - now).total_seconds() / 60)
        return Response(
            {"error": f"Too many failed attempts. Try again in {mins} minute(s)."}, status=423)

    if not user.check_password(password):
        user.failed_logins += 1
        locked = user.failed_logins >= MAX_FAILED
        if locked:
            user.locked_until = now + timedelta(minutes=LOCK_MINUTES)
            user.failed_logins = 0
        user.save(update_fields=["failed_logins", "locked_until"])
        if locked:
            return Response(
                {"error": f"Too many failed attempts. Account locked for {LOCK_MINUTES} minutes."},
                status=423)
        return bad

    user.failed_logins = 0
    user.locked_until = None
    user.save(update_fields=["failed_logins", "locked_until"])
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "user": user_payload(user)})


@api_view(["GET"])
@authentication_classes([TokenAuthentication])
@permission_classes([IsAuthenticated])
def me(request):
    return Response({"user": user_payload(request.user)})


@api_view(["POST"])
@authentication_classes([TokenAuthentication])
@permission_classes([IsAuthenticated])
def resend_verification(request):
    if not request.user.email_verified:
        send_verification(request.user)
    return Response({"ok": True})


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def verify_email(request, token):
    try:
        data = signing.loads(token, salt="verify", max_age=VERIFY_SECONDS)
        user = User.objects.get(pk=data["u"])
    except (signing.BadSignature, User.DoesNotExist):
        return HttpResponse("This verification link is invalid or has expired.", status=400)
    user.email_verified = True
    user.save(update_fields=["email_verified"])
    return HttpResponse(
        f"<h2>Email verified</h2><p>Thank you. You can now place orders.</p>"
        f"<p><a href='{SITE_URL}'>Back to Metro Shoes</a></p>")


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def password_reset_request(request):
    email = (request.data.get("email") or "").strip().lower()
    user = User.objects.filter(email__iexact=email).first()
    if user:
        token = signing.dumps({"u": user.pk, "p": user.password[-12:]}, salt="pwreset")
        notify(user.email, "Reset your Metro Shoes password",
               f"Use this link within 30 minutes: {SITE_URL}/?reset={token}")
    # Same answer whether or not the account exists (prevents account probing)
    return Response({"ok": True})


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def password_reset_confirm(request):
    token = request.data.get("token") or ""
    new_password = request.data.get("password") or ""
    try:
        data = signing.loads(token, salt="pwreset", max_age=RESET_SECONDS)
        user = User.objects.get(pk=data["u"])
        if user.password[-12:] != data["p"]:
            raise signing.BadSignature("already used")
    except (signing.BadSignature, User.DoesNotExist):
        return Response({"error": "This reset link is invalid or has expired."}, status=400)
    pw_error = password_errors(new_password)
    if pw_error:
        return Response({"error": pw_error}, status=400)
    user.set_password(new_password)
    user.failed_logins = 0
    user.locked_until = None
    user.save()
    Token.objects.filter(user=user).delete()
    return Response({"ok": True})
