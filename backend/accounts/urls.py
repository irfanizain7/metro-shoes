from django.urls import path
from . import views

urlpatterns = [
    path("register/", views.register),
    path("login/", views.login),
    path("me/", views.me),
    path("resend-verification/", views.resend_verification),
    path("verify/<str:token>/", views.verify_email),
    path("password-reset/", views.password_reset_request),
    path("password-reset/confirm/", views.password_reset_confirm),
]
