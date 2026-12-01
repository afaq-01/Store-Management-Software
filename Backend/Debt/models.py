from decimal import Decimal

from django.db import models
from django.utils import timezone


class Debt(models.Model):
    """Money a customer owes the shop (goods given on credit). Payments received later reduce what is still owed."""

    customer = models.CharField(max_length=200, unique=True)
    phone = models.CharField(max_length=30, blank=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2)  # the full amount of the debt
    note = models.CharField(max_length=300, blank=True)  # what was taken, or any reminder
    date = models.DateField(default=timezone.localdate)  # the day the debt was given
    created_at = models.DateTimeField(default=timezone.now)  # when the record was saved

    class Meta:
        ordering = ["-date", "-id"]  # newest first

    def __str__(self):
        return f"{self.customer} - {self.amount}"

    @property
    def paid(self):
        # sum() over .all() uses prefetch_related, so the list doesn't run a query per row
        return sum((p.amount for p in self.payments.all()), Decimal("0"))

    @property
    def remaining(self):
        return self.amount - self.paid


class DebtPayment(models.Model):
    """Money received back against one debt record."""

    debt = models.ForeignKey(Debt, on_delete=models.CASCADE, related_name="payments")
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    paid_at = models.DateTimeField(default=timezone.now)
    note = models.CharField(max_length=200, blank=True)

    class Meta:
        ordering = ["paid_at", "id"]  # oldest first

    def __str__(self):
        return f"{self.debt.customer} paid {self.amount}"