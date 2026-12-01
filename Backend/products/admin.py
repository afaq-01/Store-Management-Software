from django.contrib import admin

from .models import Item, Sale, SaleLine


@admin.register(Item)
class ItemAdmin(admin.ModelAdmin):
    list_display = ("name", "barcode", "category", "unit", "purchase_price", "selling_price", "profit_per_unit", "quantity", "low_stock_alert", "expiry")
    search_fields = ("name", "barcode")


class SaleLineInline(admin.TabularInline):
    model = SaleLine
    extra = 0


@admin.register(Sale)
class SaleAdmin(admin.ModelAdmin):
    list_display = ("number", "created_at", "total", "profit")
    inlines = [SaleLineInline]