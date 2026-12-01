import logging

from django.db import transaction
from django.db.models import Case, F, IntegerField, Value, When
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from .models import Item, PurchaseInvoice, Sale, SaleLine
from .Serializer import ItemSerializer, PurchaseSerializer, SaleCreateSerializer, SaleSerializer


logger = logging.getLogger(__name__)

# Sales are kept for this many calendar years: the current year and the one before it.
# When a new year starts, the oldest year is removed (in 2028, everything from 2026 goes).
SALES_KEEP_YEARS = 2


def purge_old_sales():
    """Deletes every sale older than the years we keep, together with its lines.
    Runs whenever sales are listed or a new sale is made, so no scheduler is needed.
    A problem here must never stop a sale, so errors are only logged."""
    try:
        oldest_kept_year = timezone.localdate().year - (SALES_KEEP_YEARS - 1)
        deleted, _ = Sale.objects.filter(created_at__year__lt=oldest_kept_year).delete()
        if deleted:
            logger.info("Removed sales from before %s (%s rows).", oldest_kept_year, deleted)
        return deleted
    except Exception:  # noqa: BLE001
        logger.exception("Could not remove old sales.")
        return 0


class ItemViewSet(viewsets.ModelViewSet):
    """list, add, view, edit and delete items:
    GET/POST /api/items/    GET/PUT/PATCH/DELETE /api/items/<id>/"""

    queryset = Item.objects.all()
    serializer_class = ItemSerializer

    def get_queryset(self):
        qs = super().get_queryset()  # DRF calls .all() here, giving a fresh queryset on every request
        barcode = self.request.query_params.get("barcode")
        if not barcode:
            return qs
        # GET /api/items/?barcode=6281001234567 finds the item a scanner just read.
        # The same product can exist once per supplier, so several items can share a barcode:
        # the scanner gets the one to sell first (in stock before out of stock, then the earliest
        # expiry date, then the oldest).
        in_stock_first = Case(When(quantity__gt=0, then=Value(0)), default=Value(1), output_field=IntegerField())
        return qs.filter(barcode=barcode.strip()).order_by(in_stock_first, F("expiry").asc(nulls_last=True), "id")


class SaleViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """POST /api/sales/ completes a checkout (and takes the stock out).
    GET /api/sales/ and /api/sales/<id>/ read past sales (only this year's and last year's are kept).
    Sales can't be edited or deleted by hand,
    except that one sold line can be returned (see return_line)."""

    queryset = Sale.objects.prefetch_related("lines")
    serializer_class = SaleSerializer

    def list(self, request, *args, **kwargs):
        purge_old_sales()  # the oldest year disappears when a new year starts
        return super().list(request, *args, **kwargs)

    def create(self, request, *args, **kwargs):
        purge_old_sales()
        serializer = SaleCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        sale = serializer.save()
        return Response(SaleSerializer(sale).data, status=201)

    @action(detail=True, methods=["post"], url_path=r"lines/(?P<line_id>[0-9]+)/return")
    def return_line(self, request, pk=None, line_id=None):
        """POST /api/sales/<sale id>/lines/<line id>/return/   body: { "qty": 2 }  (qty is optional)
        Takes sold quantity back: that many go back into stock and the sale's total and profit shrink
        by the same amount. Without qty, the whole line is returned. When the whole line comes back
        the line is removed, and if it was the last line, the sale is removed too."""
        with transaction.atomic():
            sale = get_object_or_404(Sale.objects.select_for_update(), pk=pk)
            line = get_object_or_404(SaleLine.objects.select_for_update(), pk=line_id, sale=sale)

            # how many to take back (default: everything on the line)
            raw = request.data.get("qty")
            if raw in (None, ""):
                qty = line.qty
            else:
                try:
                    qty = int(raw)
                except (TypeError, ValueError):
                    return Response({"detail": "The quantity must be a whole number."}, status=400)
                if qty < 1 or qty > line.qty:
                    return Response(
                        {"detail": f"You can return between 1 and {line.qty} {line.unit} of {line.name}."},
                        status=400,
                    )

            if line.item_id is None:
                return Response(
                    {"detail": f"{line.name} no longer exists in the inventory, so it can't be put back into stock."},
                    status=400,
                )

            item = Item.objects.select_for_update().get(pk=line.item_id)
            item.quantity += qty
            item.save(update_fields=["quantity"])

            money_back = line.price * qty
            sale.total -= money_back
            sale.profit -= (line.price - line.cost) * qty

            if qty == line.qty:
                line.delete()  # the whole line came back
            else:
                line.qty -= qty
                line.total -= money_back
                line.save(update_fields=["qty", "total"])

            if sale.lines.exists():
                sale.save(update_fields=["total", "profit"])
            else:
                sale.delete()  # nothing left in this sale

        return Response({"detail": f"{qty} {line.unit} of {line.name} returned to stock."})


class PurchaseViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """POST /api/purchases/ saves a purchase invoice and puts the stock into the items
    (new products are created). GET /api/purchases/ and /api/purchases/<id>/ read saved invoices.
    DELETE /api/purchases/<id>/ removes an invoice record (the stock it added stays in the items).
    GET /api/purchases/suppliers/ lists the supplier names used so far."""

    queryset = PurchaseInvoice.objects.prefetch_related("lines")
    serializer_class = PurchaseSerializer

    @action(detail=False, methods=["get"])
    def suppliers(self, request):
        names = PurchaseInvoice.objects.order_by("supplier").values_list("supplier", flat=True).distinct()
        return Response(list(names))