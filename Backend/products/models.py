from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone


class Item(models.Model):
    UNITS = [
        ("Pcs", "Pcs"), ("Box", "Box"), ("Carton", "Carton"), ("Pack", "Pack"), ("Dozen", "Dozen"),
        ("Kg", "Kg"), ("Gram", "Gram"), ("Litre", "Litre"), ("ML", "ML"),
    ]

    name = models.CharField(max_length=200)
    barcode = models.CharField(max_length=64, blank=True)
    category = models.CharField(max_length=60, default="Other")
    unit = models.CharField(max_length=20, choices=UNITS, default="Pcs")
    purchase_price = models.DecimalField(max_digits=10, decimal_places=2, default=0, validators=[MinValueValidator(0)])
    selling_price = models.DecimalField(max_digits=10, decimal_places=2, default=0, validators=[MinValueValidator(0)])
    quantity = models.PositiveIntegerField(default=0)  # quantity in stock
    low_stock_alert = models.PositiveIntegerField(default=10)  # warn when quantity falls to this number or below
    expiry = models.DateField(null=True, blank=True)
    emoji = models.CharField(max_length=8, blank=True, default="📦")
    image = models.TextField(blank=True)  # optional picture, stored as text for now
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]  # newest first, like your Inventory page
        # No unique barcode any more: the same product bought from a different supplier is its own item,
        # so several items can share a barcode.

    @property
    def profit_per_unit(self):
        # worked out from the two prices every time, so it can never go out of date
        return self.selling_price - self.purchase_price

    def __str__(self):
        return self.name


class Sale(models.Model):
    """One completed checkout. Prices are copied onto the lines, so old sales never change
    when an item's price is edited later."""

    created_at = models.DateTimeField(default=timezone.now)
    total = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    profit = models.DecimalField(max_digits=14, decimal_places=2, default=0)

    class Meta:
        ordering = ["-id"]  # newest first

    @property
    def number(self):
        return f"S-{self.pk:06d}"  # receipt number

    def __str__(self):
        return self.number


class SaleLine(models.Model):
    sale = models.ForeignKey(Sale, on_delete=models.CASCADE, related_name="lines")
    item = models.ForeignKey(Item, null=True, on_delete=models.SET_NULL, related_name="sale_lines")
    name = models.CharField(max_length=200)  # copied from the item at the time of the sale
    unit = models.CharField(max_length=20, default="Pcs")
    qty = models.PositiveIntegerField()
    price = models.DecimalField(max_digits=10, decimal_places=2)  # selling price at that moment
    cost = models.DecimalField(max_digits=10, decimal_places=2, default=0)  # purchase price at that moment
    total = models.DecimalField(max_digits=14, decimal_places=2)

    class Meta:
        ordering = ["id"]


class PurchaseInvoice(models.Model):
    """Stock received from a supplier. Saving one adds the stock to the items (creating items that are new)."""

    no = models.CharField(max_length=50, blank=True)  # the supplier's invoice number; filled in automatically if left empty
    supplier = models.CharField(max_length=200)
    receive_date = models.DateField()
    total = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-id"]  # newest first
        constraints = [
            models.UniqueConstraint(fields=["no", "supplier"], name="unique_invoice_no_per_supplier"),
        ]

    def __str__(self):
        return f"{self.no} - {self.supplier}"


class PurchaseLine(models.Model):
    invoice = models.ForeignKey(PurchaseInvoice, on_delete=models.CASCADE, related_name="lines")
    item = models.ForeignKey(Item, null=True, on_delete=models.SET_NULL, related_name="purchase_lines")
    barcode = models.CharField(max_length=64, blank=True)
    name = models.CharField(max_length=200)
    qty = models.PositiveIntegerField()
    unit = models.CharField(max_length=20, default="Pcs")
    purchase_price = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    # The invoice page no longer has a discount column and always sends 0. The column stays (default 0)
    # so old invoices keep their discount and nothing has to be deleted.
    disc = models.DecimalField(max_digits=5, decimal_places=2, default=0)  # discount % on the purchase price
    selling_price = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    batch = models.CharField(max_length=60, blank=True)
    expiry = models.DateField(null=True, blank=True)  # full expiry date (was MM/YYYY text)
    gross = models.DecimalField(max_digits=14, decimal_places=2, default=0)

    class Meta:
        ordering = ["id"]  # lines stay in the order they were entered on the invoice