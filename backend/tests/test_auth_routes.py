import os
import sys
import tempfile
import unittest
import uuid
from pathlib import Path

from fastapi.testclient import TestClient


_TEST_DIRECTORY = tempfile.TemporaryDirectory(prefix="prirat-auth-tests-")
_TEST_PATH = Path(_TEST_DIRECTORY.name)
os.environ.update({
    "AUTH_SECRET_KEY": "test-only-auth-secret-that-is-never-used-outside-tests",
    "AUTH_DATABASE_PATH": str(_TEST_PATH / "users.db"),
    "INTERVIEW_DB": str(_TEST_PATH / "interview.db"),
    "FRONTEND_ORIGINS": "https://frontend.example.test",
    "COOKIE_SECURE": "false",
    "COOKIE_SAMESITE": "lax",
    "CSRF_ENABLED": "true",
    "MAX_FAILED_ATTEMPTS": "5",
    "LOCKOUT_MINUTES": "15",
})

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import auth as auth_module  # noqa: E402
import main  # noqa: E402


class AuthRouteTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(main.app)
        for limiter in (
            auth_module.login_limiter,
            auth_module.register_limiter,
            auth_module.refresh_limiter,
        ):
            with limiter.lock:
                limiter.hits.clear()

    def tearDown(self):
        self.client.close()

    def registration_payload(self):
        return {
            "name": "Example User",
            "email": f"{uuid.uuid4().hex}@example.test",
            "password": "SecurePass987!",
        }

    def create_account(self):
        payload = self.registration_payload()
        response = self.client.post("/api/auth/register", json=payload)
        self.assertEqual(response.status_code, 200)
        return payload

    def test_registration_rejects_email_name_and_common_passwords(self):
        email_name = f"exampleuser-{uuid.uuid4().hex[:8]}@example.test"
        response = self.client.post("/api/auth/register", json={
            "name": "Example User",
            "email": email_name,
            "password": email_name.split("@")[0] + "123!",
        })
        self.assertEqual(response.status_code, 400)
        self.assertIn("not contain your email name", response.json()["detail"])

        response = self.client.post("/api/auth/register", json={
            "name": "Example User",
            "email": f"{uuid.uuid4().hex}@example.test",
            "password": "password123",
        })
        self.assertEqual(response.status_code, 400)
        self.assertIn("commonly used password", response.json()["detail"])

    def test_registration_sets_session_cookies_and_rejects_duplicate_account(self):
        payload = self.registration_payload()
        response = self.client.post("/api/auth/register", json=payload)
        self.assertEqual(response.status_code, 200)

        cookie_headers = response.headers.get_list("set-cookie")
        cookie_names = {header.split("=", 1)[0] for header in cookie_headers}
        self.assertEqual(
            cookie_names,
            {"access_token", "refresh_token", "remember_session", "csrf_token"},
        )
        self.assertTrue(any("access_token=" in value and "HttpOnly" in value for value in cookie_headers))
        self.assertTrue(any("csrf_token=" in value and "HttpOnly" not in value for value in cookie_headers))

        duplicate = self.client.post("/api/auth/register", json=payload)
        self.assertEqual(duplicate.status_code, 409)

    def test_login_success_restores_user_and_refresh_requires_csrf(self):
        payload = self.create_account()
        self.client.cookies.clear()

        login = self.client.post("/api/auth/login", json={
            "email": payload["email"],
            "password": payload["password"],
        })
        self.assertEqual(login.status_code, 200)
        self.assertEqual(login.json()["user"]["email"], payload["email"])
        self.assertEqual(
            self.client.get("/api/auth/me").json()["user"]["email"],
            payload["email"],
        )

        csrf = self.client.cookies.get("csrf_token")
        rejected = self.client.post("/api/auth/refresh", headers={"X-CSRF-Token": "invalid"})
        self.assertEqual(rejected.status_code, 403)

        refreshed = self.client.post("/api/auth/refresh", headers={"X-CSRF-Token": csrf})
        self.assertEqual(refreshed.status_code, 200)
        self.assertTrue(refreshed.json()["success"])

    def test_wrong_password_returns_401_then_account_lockout_returns_429(self):
        payload = self.create_account()
        self.client.cookies.clear()

        for _ in range(5):
            rejected = self.client.post("/api/auth/login", json={
                "email": payload["email"],
                "password": "WrongPassword947!",
            })
            self.assertEqual(rejected.status_code, 401)

        locked = self.client.post("/api/auth/login", json={
            "email": payload["email"],
            "password": "WrongPassword947!",
        })
        self.assertEqual(locked.status_code, 429)
        self.assertIn("Retry-After", locked.headers)


if __name__ == "__main__":
    unittest.main()
