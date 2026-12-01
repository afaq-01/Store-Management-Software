from rest_framework.routers import DefaultRouter

from .views import ItemViewSet, PurchaseViewSet, SaleViewSet

router = DefaultRouter()
router.register("items", ItemViewSet, basename="item")
router.register("sales", SaleViewSet, basename="sale")
router.register("purchases", PurchaseViewSet, basename="purchase")

urlpatterns = router.urls