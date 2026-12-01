from rest_framework.routers import SimpleRouter

from .views import DebtViewSet

router = SimpleRouter()
router.register("debts", DebtViewSet)  # /api/debts/ (the address the Debt Record page already uses)

urlpatterns = router.urls