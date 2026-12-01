from decimal import Decimal

from rest_framework import serializers

from .models import Debt, DebtPayment


class DebtPaymentSerializer(serializers.ModelSerializer):
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.01"))
    note = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")

    class Meta:
        model = DebtPayment
        fields = ["id", "amount", "paid_at", "note"]
        read_only_fields = ["paid_at"]


class DebtSerializer(serializers.ModelSerializer):
    customer = serializers.CharField(max_length=200)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    note = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.01"))
    date = serializers.DateField(required=False)  # left out = today
    paid = serializers.SerializerMethodField()  # total received so far
    remaining = serializers.SerializerMethodField()  # what is still owed
    payments = DebtPaymentSerializer(many=True, read_only=True)

    class Meta:
        model = Debt
        fields = ["id", "customer", "phone", "amount", "note", "date", "created_at", "paid", "remaining", "payments"]
        read_only_fields = ["created_at"]

    def get_paid(self, obj):
        return obj.paid

    def get_remaining(self, obj):
        return obj.remaining

    def validate_amount(self, value):
        # When editing, the debt can't be lowered below what has already been received
        if self.instance and value < self.instance.paid:
            raise serializers.ValidationError(
                f"Amount can't be less than what is already paid ({self.instance.paid})."
            )
        return value