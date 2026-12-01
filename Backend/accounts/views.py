
from django.contrib.auth import authenticate
from rest_framework.authtoken.models import Token
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView


def user_info(user):
    return {
        "username": user.get_username(),
        "is_admin": bool(user.is_staff or user.is_superuser)
    }


class LoginView(APIView):

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request):

        data = request.data if isinstance(request.data, dict) else {}

        username = str(data.get("username", "")).strip()
        password = str(data.get("password", ""))

        user = authenticate(
            request,
            username=username,
            password=password
        ) if username and password else None

        if user is None:
            return Response(
                {"detail": "Wrong username or password."},
                status=400
            )

        token, _ = Token.objects.get_or_create(user=user)

        return Response({
            "token": token.key,
            "user": user_info(user)
        })


class LogoutView(APIView):

    permission_classes = [IsAuthenticated]

    def post(self, request):

        Token.objects.filter(user=request.user).delete()

        return Response(status=204)


class MeView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        return Response(user_info(request.user))


        from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        old = str(request.data.get("old_password", ""))
        new = str(request.data.get("new_password", ""))

        if not request.user.check_password(old):
            return Response({"detail": "Your current password is wrong."}, status=400)

        if not new:
            return Response({"detail": "Enter a new password."}, status=400)

        request.user.set_password(new)
        request.user.save()

        # Replace the token so any old login stops working, and give this browser the new one
        Token.objects.filter(user=request.user).delete()
        token = Token.objects.create(user=request.user)
        return Response({"token": token.key})
