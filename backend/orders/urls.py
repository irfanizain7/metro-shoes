from django.urls import path
from . import staff_views as sv
from . import views

urlpatterns = [
    path("addresses/", views.addresses),
    path("addresses/<int:pk>/", views.address_detail),
    path("checkout/start/", views.checkout_start),
    path("orders/", views.orders),
    path("orders/<str:number>/", views.order_detail),
    path("orders/<str:number>/cancel/", views.order_cancel),
    path("orders/<str:number>/return/", views.order_return),
    path("staff/dashboard/", sv.dashboard),
    path("staff/orders/", sv.order_queue),
    path("staff/orders/<str:number>/", sv.order_detail),
    path("staff/orders/<str:number>/contact/", sv.contact),
    path("staff/orders/<str:number>/confirm/", sv.confirm),
    path("staff/orders/<str:number>/status/", sv.set_status),
    path("staff/orders/<str:number>/cancel/", sv.cancel),
    path("staff/orders/<str:number>/receive-return/", sv.receive_return),
    path("staff/stock/", sv.stock_list),
    path("staff/stock/<int:variant_id>/adjust/", sv.stock_adjust),
    path("staff/stock/<int:variant_id>/history/", sv.stock_history),
]
