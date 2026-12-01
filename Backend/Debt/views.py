from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.shortcuts import get_object_or_404
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from .models import Debt
from .Serializers import DebtPaymentSerializer, DebtSerializer


class DebtViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """POST /api/debts/ saves a new debt record. GET /api/debts/ and /api/debts/<id>/ read them
    (with what was paid and what is still owed). PATCH /api/debts/<id>/ edits a record.
    DELETE /api/debts/<id>/ removes a record and its payments.
    POST /api/debts/<id>/payments/ records money received back against a debt."""

    queryset = Debt.objects.prefetch_related("payments")
    serializer_class = DebtSerializer

    @action(detail=True, methods=["post"], url_path="payments")
    def add_payment(self, request, pk=None):
        serializer = DebtPaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        amount = serializer.validated_data["amount"]

        with transaction.atomic():
            debt = get_object_or_404(Debt.objects.select_for_update(), pk=pk)
            paid = debt.payments.aggregate(total=Sum("amount"))["total"] or Decimal("0")
            remaining = debt.amount - paid
            if remaining <= 0:
                return Response({"amount": ["This debt is already fully paid."]}, status=400)
            if amount > remaining:
                return Response({"amount": [f"Only PKR {remaining:,.2f} is still owed on this record."]}, status=400)
            serializer.save(debt=debt)

        debt = Debt.objects.prefetch_related("payments").get(pk=pk)
        return Response(DebtSerializer(debt).data, status=201)