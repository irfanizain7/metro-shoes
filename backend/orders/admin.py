from django.contrib import admin

from .models import Address, ContactAttempt, Order, OrderItem, OrderStatusLog, PromoCode


class ItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0


class LogInline(admin.TabularInline):
    model = OrderStatusLog
    extra = 0
    readonly_fields = ("from_status", "to_status", "changed_by", "note", "at")


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ("number", "user", "status", "currency", "total", "payment_method", "placed_at")
    list_filter = ("status", "region", "payment_method")
    search_fields = ("number", "user__email")
    inlines = [ItemInline, LogInline]


admin.site.register(PromoCode)
admin.site.register(Address)
admin.site.register(ContactAttempt)
