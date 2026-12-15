from django.urls import path
from . import views

urlpatterns = [
    path("products/", views.product_list),
    path("quote/", views.quote_view),
    path("log-error/", views.client_error_view),
]
