from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction
from rest_framework import serializers

from .models import Item, PurchaseInvoice, PurchaseLine, Sale, SaleLine


class ItemSerializer(serializers.ModelSerializer):
    supplier = serializers.SerializerMethodField()  # supplier of the latest purchase of this item
    invoice_no = serializers.SerializerMethodField()  # invoice number of that purchase
    barcode = serializers.CharField(max_length=64, required=False, allow_blank=True)
    expiry = serializers.DateField(required=False, allow_null=True)
    profit_per_unit = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)

    class Meta:
        model = Item
        fields = [
            "id", "emoji", "image", "name", "barcode", "unit",
            "purchase_price", "selling_price", "profit_per_unit",
            "quantity", "low_stock_alert", "expiry", "supplier", "invoice_no",
        ]

    def _last_purchase(self, obj):
        # The item list adds last_supplier / last_invoice_no in one query. A single item looks them up here.
        if not hasattr(obj, "last_supplier"):
            line = PurchaseLine.objects.filter(item=obj).select_related("invoice").order_by("-invoice_id", "-id").first()
            obj.last_supplier = line.invoice.supplier if line else ""
            obj.last_invoice_no = line.invoice.no if line else ""
        return obj

    def get_supplier(self, obj):
        return self._last_purchase(obj).last_supplier or ""

    def get_invoice_no(self, obj):
        return self._last_purchase(obj).last_invoice_no or ""

    def to_internal_value(self, data):
        # the form sends "" when no expiry date is picked; the database wants None
        data = data.copy()
        if data.get("expiry") == "":
            data["expiry"] = None
        return super().to_internal_value(data)

    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Item name is required.")
        return value

    def validate_barcode(self, value):
        # The same product bought from different suppliers is stored as separate items,
        # so two items are allowed to share a barcode.
        return value.strip()


# ---------------- Sales ----------------
class SaleLineInputSerializer(serializers.Serializer):
    """What the checkout sends for each scanned item. The price is optional: without it the server
    uses the item's own selling price. With it, that price is used for this sale only (the item's
    selling price is not changed), even if it is lower than the purchase price."""

    item = serializers.PrimaryKeyRelatedField(queryset=Item.objects.all())
    qty = serializers.IntegerField(min_value=1, max_value=9999)
    price = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0, required=False)


class SaleCreateSerializer(serializers.Serializer):
    lines = SaleLineInputSerializer(many=True, allow_empty=False)

    @transaction.atomic
    def create(self, validated):
        # Lines are merged when they have the same item AND the same price.
        # The same item at two different prices stays on two lines.
        wanted = {}  # (item id, price) -> quantity
        chosen = {}  # item id -> Item
        for line in validated["lines"]:
            item = line["item"]
            price = line.get("price")
            if price is None:
                price = item.selling_price
            key = (item.pk, price)
            wanted[key] = wanted.get(key, 0) + line["qty"]
            chosen[item.pk] = item

        # how many of each item are needed in total, whatever the prices
        needed = {}
        for (pk, _price), qty in wanted.items():
            needed[pk] = needed.get(pk, 0) + qty

        # lock the rows so two checkouts can't sell the same last items
        items = {i.pk: i for i in Item.objects.select_for_update().filter(pk__in=needed)}

        short = [
            f"Not enough stock for {items[pk].name}: only {items[pk].quantity} left."
            for pk, qty in needed.items()
            if items[pk].quantity < qty
        ]
        if short:
            raise serializers.ValidationError({"lines": short})  # nothing has been changed yet

        sale = Sale.objects.create()
        total = profit = 0
        for (pk, price), qty in wanted.items():
            item = items[pk]
            line_total = price * qty
            SaleLine.objects.create(
                sale=sale, item=item, name=item.name, unit=item.unit, qty=qty,
                price=price, cost=item.purchase_price, total=line_total,
            )
            item.quantity -= qty
            item.save(update_fields=["quantity"])
            total += line_total
            profit += (price - item.purchase_price) * qty  # negative when sold below the purchase price

        sale.total, sale.profit = total, profit
        sale.save(update_fields=["total", "profit"])
        return sale


class SaleLineSerializer(serializers.ModelSerializer):
    class Meta:
        model = SaleLine
        fields = ["id", "item", "name", "unit", "qty", "price", "total"]


class SaleSerializer(serializers.ModelSerializer):
    number = serializers.CharField(read_only=True)
    lines = SaleLineSerializer(many=True, read_only=True)

    class Meta:
        model = Sale
        fields = ["id", "number", "created_at", "total", "profit", "lines"]


# ---------------- Purchase invoices ----------------
class PurchaseLineSerializer(serializers.ModelSerializer):
    barcode = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    name = serializers.CharField(max_length=200)
    qty = serializers.IntegerField(min_value=1, max_value=999999)
    unit = serializers.ChoiceField(choices=Item.UNITS, default="Pcs")
    purchase_price = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0)
    # The invoice page no longer has a discount column and always sends 0. Kept (default 0) so old invoices still work.
    disc = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=0, max_value=100, required=False, default=0)
    selling_price = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0)
    batch = serializers.CharField(max_length=60, required=False, allow_blank=True, default="")
    expiry = serializers.DateField(required=False, allow_null=True, default=None)  # full date: YYYY-MM-DD
    gross = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    # The icon picked on the invoice page. Only used when a NEW item is created; it is not stored on the line.
    emoji = serializers.CharField(max_length=8, required=False, allow_blank=True, default="", write_only=True)
    image = serializers.CharField(required=False, allow_blank=True, default="", write_only=True)
    # Optional low-stock alert level for the item. Not stored on the line: it is applied to the Item itself.
    # Left out by the page when the box is empty (a new item then gets the model default).
    low_stock_alert = serializers.IntegerField(min_value=0, max_value=999999, required=False, write_only=True)

    class Meta:
        model = PurchaseLine
        fields = [
            "item", "barcode", "name", "qty", "unit", "purchase_price", "disc", "selling_price",
            "batch", "expiry", "gross", "emoji", "image", "low_stock_alert",
        ]
        read_only_fields = ["item"]

    def to_internal_value(self, data):
        # the page sends "" when no expiry date is picked; the database wants None
        if isinstance(data, dict):
            data = {**data, "expiry": data.get("expiry") or None}
        return super().to_internal_value(data)


class PurchaseSerializer(serializers.ModelSerializer):
    lines = PurchaseLineSerializer(many=True, allow_empty=False)
    new_items = serializers.SerializerMethodField()
    restocked_items = serializers.SerializerMethodField()

    class Meta:
        model = PurchaseInvoice
        fields = ["id", "no", "supplier", "receive_date", "total", "created_at", "lines", "new_items", "restocked_items"]
        read_only_fields = ["total", "created_at"]
        extra_kwargs = {"no": {"required": False, "allow_blank": True}}
        validators = []  # the duplicate check is done in validate() below, so an empty "no" is allowed

    def get_new_items(self, obj):
        return getattr(obj, "_new_items", None)

    def get_restocked_items(self, obj):
        return getattr(obj, "_restocked_items", None)

    def validate(self, attrs):
        no = attrs.get("no", "").strip()
        if no and PurchaseInvoice.objects.filter(no=no, supplier=attrs["supplier"].strip()).exists():
            raise serializers.ValidationError({"no": [f"Invoice {no} from this supplier is already saved."]})
        return attrs

    @transaction.atomic
    def create(self, validated):
        """Save the invoice and put the stock into the items, all or nothing.
        Each row finds its item by barcode (or by name when the barcode is empty);
        if there is no such item, a new one is created."""
        lines = validated.pop("lines")
        invoice = PurchaseInvoice.objects.create(**validated)
        supplier = invoice.supplier.strip()
        if not invoice.no:
            invoice.no = f"PI-{invoice.pk:06d}"

        total = Decimal("0")
        created = restocked = 0
        for line in lines:
            # these three belong to the Item, not to PurchaseLine; take them out so they aren't passed to it
            emoji = line.pop("emoji", "")
            image = line.pop("image", "")
            low_alert = line.pop("low_stock_alert", None)  # None = the page left the box empty

            # The same product bought from a different supplier is kept as its own item, so each
            # supplier's stock, prices and expiry stay separate. Only the same supplier restocks an item.
            if line["barcode"]:
                same_product = Item.objects.select_for_update().filter(barcode=line["barcode"])
            else:
                same_product = Item.objects.select_for_update().filter(name__iexact=line["name"])
            bought_from_supplier = PurchaseLine.objects.filter(
                item__isnull=False, invoice__supplier__iexact=supplier
            ).values("item_id")
            ever_bought = PurchaseLine.objects.filter(item__isnull=False).values("item_id")
            item = (
                same_product.filter(pk__in=bought_from_supplier).first()
                # an item that no invoice mentions any more (for example its invoice was deleted) is reused
                or same_product.exclude(pk__in=ever_bought).first()
            )

            expiry_date = line["expiry"]  # a real date (or None): the page sends the full date

            if item:
                item.quantity += line["qty"]
                item.purchase_price = line["purchase_price"]
                item.selling_price = line["selling_price"]
                item.unit = line["unit"]
                if expiry_date:
                    item.expiry = expiry_date
                if low_alert is not None:
                    item.low_stock_alert = low_alert  # an existing item keeps its level unless a new one is sent
                item.save()  # an existing item keeps its own icon
                restocked += 1
            else:
                item = Item.objects.create(
                    name=line["name"], barcode=line["barcode"], unit=line["unit"],
                    purchase_price=line["purchase_price"], selling_price=line["selling_price"],
                    quantity=line["qty"], expiry=expiry_date,
                    emoji=emoji or "📦", image=image,
                    # when no level is sent, the model default (10) applies
                    **({"low_stock_alert": low_alert} if low_alert is not None else {}),
                )
                created += 1

            gross = (line["qty"] * line["purchase_price"] * (Decimal(100) - line["disc"]) / 100).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            total += gross
            PurchaseLine.objects.create(invoice=invoice, item=item, gross=gross, **line)

        invoice.total = total
        invoice.save(update_fields=["no", "total"])
        invoice._new_items, invoice._restocked_items = created, restocked
        return invoice