"""
Advanced authentication router for FastAPI.

Features
--------
* scrypt password hashing with self-describing hashes + automatic rehash on login
  (legacy "salt$hash" hashes from the old version still work)
* Short-lived access JWT (15 min) + rotating, DB-backed refresh tokens (7 days)
* Refresh-token reuse detection (a replayed token revokes the whole session family)
* Real logout (server-side revocation) and "log out everywhere"
* Account lockout after repeated failures + per-IP rate limiting
* Timing-safe login (no user enumeration through response time)
* Double-submit-cookie CSRF protection for cookie-authenticated requests
* Password policy, change-password endpoint, token invalidation on password change
* Roles + `require_role()` dependency, active/disabled accounts
* Audit log table
* Safe SQLite usage (WAL, foreign keys, connections always closed) and
  automatic, non-destructive schema migration of the old `users` table
"""

import hashlib
import os
import re
import secrets
import sqlite3
import threading
import time
import uuid
from collections import defaultdict, deque
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Callable, Optional

import jwt
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field


# ---------------- CONFIG ----------------

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

DATABASE_PATH = Path(
    os.getenv("AUTH_DATABASE_PATH", str(BASE_DIR / "users.db"))
).expanduser()
if not DATABASE_PATH.is_absolute():
    DATABASE_PATH = BASE_DIR / DATABASE_PATH

SECRET_KEY = os.getenv("AUTH_SECRET_KEY")
if not SECRET_KEY:
    raise RuntimeError("AUTH_SECRET_KEY is missing. Add it to backend/.env")
if len(SECRET_KEY) < 32:
    raise RuntimeError("AUTH_SECRET_KEY must be at least 32 characters long.")

ALGORITHM = "HS256"
JWT_ISSUER = os.getenv("AUTH_ISSUER", "my-app")
JWT_AUDIENCE = os.getenv("AUTH_AUDIENCE", "my-app-users")

ACCESS_TOKEN_MINUTES = int(os.getenv("ACCESS_TOKEN_MINUTES", "15"))
REFRESH_TOKEN_DAYS = int(os.getenv("REFRESH_TOKEN_DAYS", "7"))

MAX_FAILED_ATTEMPTS = int(os.getenv("MAX_FAILED_ATTEMPTS", "5"))
LOCKOUT_MINUTES = int(os.getenv("LOCKOUT_MINUTES", "15"))

COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"
COOKIE_SAMESITE = os.getenv("COOKIE_SAMESITE", "lax").lower()
CSRF_ENABLED = os.getenv("CSRF_ENABLED", "true").lower() == "true"
TRUST_PROXY = os.getenv("TRUST_PROXY", "false").lower() == "true"

if COOKIE_SAMESITE not in {"lax", "strict", "none"}:
    raise RuntimeError("COOKIE_SAMESITE must be lax, strict or none.")
if COOKIE_SAMESITE == "none" and not COOKIE_SECURE:
    raise RuntimeError("COOKIE_SAMESITE=none requires COOKIE_SECURE=true.")

ACCESS_COOKIE = "access_token"
REFRESH_COOKIE = "refresh_token"
CSRF_COOKIE = "csrf_token"
REMEMBER_COOKIE = "remember_session"
CSRF_HEADER = "X-CSRF-Token"

# scrypt parameters (memory ~ 128 * N * r bytes = 32 MiB)
SCRYPT_N = 2**15
SCRYPT_R = 8
SCRYPT_P = 1
SCRYPT_MAXMEM = 128 * 1024 * 1024

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")

COMMON_PASSWORDS = {
    "password", "password1", "password123", "12345678", "123456789",
    "1234567890", "qwerty123", "qwertyuiop", "iloveyou", "admin123",
    "welcome1", "letmein123", "abc12345", "11111111", "00000000",
}


# ---------------- HELPERS ----------------

def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def to_iso(dt: datetime) -> str:
    return dt.isoformat()


def from_iso(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    dt = datetime.fromisoformat(value)
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def sha256_hex(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def client_ip(request: Request) -> str:
    if TRUST_PROXY:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def client_agent(request: Request) -> str:
    return (request.headers.get("user-agent") or "")[:255]


# ---------------- DATABASE ----------------

@contextmanager
def get_connection():
    """Yield a connection that commits on success, rolls back on error and
    is ALWAYS closed (sqlite3's own `with` does not close it)."""
    connection = sqlite3.connect(DATABASE_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


# Columns added by this version; applied to an existing users table if missing.
USER_MIGRATIONS = {
    "role": "TEXT NOT NULL DEFAULT 'user'",
    "is_active": "INTEGER NOT NULL DEFAULT 1",
    "failed_attempts": "INTEGER NOT NULL DEFAULT 0",
    "locked_until": "TEXT",
    "last_login_at": "TEXT",
    "password_changed_at": "TEXT",
}


def initialize_database():
    with get_connection() as connection:
        connection.execute("PRAGMA journal_mode = WAL")

        connection.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        """)

        existing = {
            row["name"] for row in connection.execute("PRAGMA table_info(users)")
        }
        for column, definition in USER_MIGRATIONS.items():
            if column not in existing:
                connection.execute(
                    f"ALTER TABLE users ADD COLUMN {column} {definition}"
                )

        connection.execute("""
            CREATE TABLE IF NOT EXISTS refresh_tokens (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                token_hash TEXT NOT NULL UNIQUE,
                family_id TEXT NOT NULL,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                revoked_at TEXT,
                ip TEXT,
                user_agent TEXT
            )
        """)
        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_refresh_user ON refresh_tokens(user_id)"
        )
        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_refresh_family ON refresh_tokens(family_id)"
        )

        connection.execute("""
            CREATE TABLE IF NOT EXISTS audit_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                event TEXT NOT NULL,
                detail TEXT,
                ip TEXT,
                user_agent TEXT,
                created_at TEXT NOT NULL
            )
        """)


initialize_database()


def audit(event: str, request: Request, user_id: Optional[int] = None,
          detail: Optional[str] = None):
    try:
        with get_connection() as connection:
            connection.execute(
                """
                INSERT INTO audit_log
                (user_id, event, detail, ip, user_agent, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (user_id, event, detail, client_ip(request),
                 client_agent(request), to_iso(utcnow())),
            )
    except sqlite3.Error:
        pass  # auditing must never break the request


# ---------------- RATE LIMITING (in-memory, per process) ----------------

class RateLimiter:
    """Sliding-window limiter. For multi-worker deployments use Redis instead."""

    def __init__(self, limit: int, window_seconds: int):
        self.limit = limit
        self.window = window_seconds
        self.hits = defaultdict(deque)
        self.lock = threading.Lock()

    def check(self, key: str):
        now = time.monotonic()
        with self.lock:
            q = self.hits[key]
            while q and now - q[0] > self.window:
                q.popleft()
            if len(q) >= self.limit:
                retry = int(self.window - (now - q[0])) + 1
                raise HTTPException(
                    status_code=429,
                    detail="Too many requests. Please try again later.",
                    headers={"Retry-After": str(retry)},
                )
            q.append(now)


login_limiter = RateLimiter(limit=20, window_seconds=600)
register_limiter = RateLimiter(limit=10, window_seconds=3600)
refresh_limiter = RateLimiter(limit=60, window_seconds=600)


# ---------------- PASSWORD SECURITY ----------------

def _scrypt(password: str, salt: bytes, n: int, r: int, p: int) -> bytes:
    return hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt, n=n, r=r, p=p,
        maxmem=SCRYPT_MAXMEM,
    )


def hash_password(password: str) -> str:
    """Format: scrypt$N$r$p$salt_hex$hash_hex"""
    salt = secrets.token_bytes(16)
    digest = _scrypt(password, salt, SCRYPT_N, SCRYPT_R, SCRYPT_P)
    return f"scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${salt.hex()}${digest.hex()}"


def _parse_hash(stored: str):
    parts = stored.split("$")
    if len(parts) == 2:  # legacy format from the previous version
        return 2**14, 8, 1, bytes.fromhex(parts[0]), bytes.fromhex(parts[1])
    if len(parts) == 6 and parts[0] == "scrypt":
        return (int(parts[1]), int(parts[2]), int(parts[3]),
                bytes.fromhex(parts[4]), bytes.fromhex(parts[5]))
    raise ValueError("Unknown hash format")


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        n, r, p, salt, expected = _parse_hash(stored_hash)
        actual = _scrypt(password, salt, n, r, p)
        return secrets.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def needs_rehash(stored_hash: str) -> bool:
    try:
        n, r, p, _, _ = _parse_hash(stored_hash)
        return (n, r, p) != (SCRYPT_N, SCRYPT_R, SCRYPT_P) or stored_hash.count("$") == 1
    except (ValueError, TypeError):
        return True


# Used to burn the same CPU time when the email doesn't exist.
DUMMY_HASH = hash_password(secrets.token_urlsafe(16))


def validate_password_strength(password: str, email: str = "", name: str = ""):
    problems = []
    if len(password) < 8:
        problems.append("at least 8 characters")
    if not re.search(r"[A-Za-z]", password):
        problems.append("at least one letter")
    if not re.search(r"\d", password):
        problems.append("at least one number")
    lowered = password.lower()
    if lowered in COMMON_PASSWORDS:
        problems.append("not be a commonly used password")
    local = email.split("@")[0].lower() if email else ""
    if local and len(local) >= 4 and local in lowered:
        problems.append("not contain your email name")
    if problems:
        raise HTTPException(
            status_code=400,
            detail="Password must contain " + ", ".join(problems) + ".",
        )


# ---------------- TOKENS ----------------

def create_access_token(user_id: int, email: str, role: str) -> str:
    now = utcnow()
    payload = {
        "sub": str(user_id),
        "email": email,
        "role": role,
        "type": "access",
        "jti": uuid.uuid4().hex,
        "iss": JWT_ISSUER,
        "aud": JWT_AUDIENCE,
        "iat": now,
        "exp": now + timedelta(minutes=ACCESS_TOKEN_MINUTES),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def issue_refresh_token(connection, user_id: int, request: Request,
                        family_id: Optional[str] = None) -> str:
    raw = secrets.token_urlsafe(48)
    now = utcnow()
    connection.execute(
        """
        INSERT INTO refresh_tokens
        (user_id, token_hash, family_id, created_at, expires_at, ip, user_agent)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            user_id,
            sha256_hex(raw),
            family_id or uuid.uuid4().hex,
            to_iso(now),
            to_iso(now + timedelta(days=REFRESH_TOKEN_DAYS)),
            client_ip(request),
            client_agent(request),
        ),
    )
    return raw


def revoke_family(connection, family_id: str):
    connection.execute(
        "UPDATE refresh_tokens SET revoked_at = ? WHERE family_id = ? AND revoked_at IS NULL",
        (to_iso(utcnow()), family_id),
    )


def revoke_all_for_user(connection, user_id: int):
    connection.execute(
        "UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL",
        (to_iso(utcnow()), user_id),
    )


def purge_expired_tokens(connection):
    cutoff = to_iso(utcnow() - timedelta(days=1))
    connection.execute("DELETE FROM refresh_tokens WHERE expires_at < ?", (cutoff,))


# ---------------- COOKIES & CSRF ----------------

def set_session_cookies(
    response: Response,
    access: str,
    refresh: str,
    remember: bool = True,
):
    common = dict(secure=COOKIE_SECURE, samesite=COOKIE_SAMESITE)
    refresh_max_age = REFRESH_TOKEN_DAYS * 86400 if remember else None

    response.set_cookie(
        ACCESS_COOKIE, access, httponly=True, path="/",
        max_age=ACCESS_TOKEN_MINUTES * 60 if remember else None, **common,
    )
    # Refresh cookie is only ever sent to the auth endpoints.
    response.set_cookie(
        REFRESH_COOKIE, refresh, httponly=True, path="/api/auth",
        max_age=refresh_max_age, **common,
    )
    response.set_cookie(
        REMEMBER_COOKIE,
        "true" if remember else "false",
        httponly=True,
        path="/api/auth",
        max_age=refresh_max_age,
        **common,
    )
    # CSRF cookie must be readable by JS so the frontend can echo it in a header.
    response.set_cookie(
        CSRF_COOKIE, secrets.token_urlsafe(32), httponly=False, path="/",
        max_age=refresh_max_age, **common,
    )


def clear_session_cookies(response: Response):
    common = dict(secure=COOKIE_SECURE, samesite=COOKIE_SAMESITE)
    response.delete_cookie(ACCESS_COOKIE, httponly=True, path="/", **common)
    response.delete_cookie(REFRESH_COOKIE, httponly=True, path="/api/auth", **common)
    response.delete_cookie(REMEMBER_COOKIE, httponly=True, path="/api/auth", **common)
    response.delete_cookie(CSRF_COOKIE, path="/", **common)


def verify_csrf(request: Request):
    """Double-submit cookie check. Frontend must send X-CSRF-Token = csrf_token cookie."""
    if not CSRF_ENABLED:
        return
    cookie = request.cookies.get(CSRF_COOKIE)
    header = request.headers.get(CSRF_HEADER)
    if not cookie or not header or not secrets.compare_digest(cookie, header):
        raise HTTPException(status_code=403, detail="CSRF validation failed.")


# ---------------- CURRENT USER / ROLES ----------------

def get_current_user(request: Request) -> dict:
    token = request.cookies.get(ACCESS_COOKIE)
    if not token:
        raise HTTPException(status_code=401, detail="Please log in first.")

    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM],
            issuer=JWT_ISSUER,
            audience=JWT_AUDIENCE,
            options={"require": ["exp", "iat", "sub", "jti"]},
        )
        if payload.get("type") != "access":
            raise ValueError("wrong token type")
        user_id = int(payload["sub"])
        issued_at = int(payload["iat"])
    except (jwt.InvalidTokenError, ValueError, KeyError, TypeError):
        raise HTTPException(
            status_code=401,
            detail="Session expired. Please log in again.",
        )

    with get_connection() as connection:
        user = connection.execute(
            """
            SELECT id, name, email, role, is_active, password_changed_at
            FROM users WHERE id = ?
            """,
            (user_id,),
        ).fetchone()

    if not user:
        raise HTTPException(status_code=401, detail="User account not found.")
    if not user["is_active"]:
        raise HTTPException(status_code=403, detail="This account is disabled.")

    changed = from_iso(user["password_changed_at"])
    if changed and issued_at < int(changed.timestamp()):
        raise HTTPException(
            status_code=401,
            detail="Password was changed. Please log in again.",
        )

    return {
        "id": user["id"],
        "name": user["name"],
        "email": user["email"],
        "role": user["role"],
    }


def require_role(*roles: str) -> Callable:
    """Usage: @app.get('/admin', dependencies=[Depends(require_role('admin'))])"""
    def checker(user: dict = Depends(get_current_user)) -> dict:
        if user["role"] not in roles:
            raise HTTPException(status_code=403, detail="Not enough permissions.")
        return user
    return checker


# ---------------- REQUEST MODELS ----------------

class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=1, max_length=128)
    remember_me: bool = True


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


def public_user(row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "role": row["role"],
    }


def start_session(
    response: Response,
    request: Request,
    connection,
    user,
    remember: bool = True,
) -> None:
    access = create_access_token(user["id"], user["email"], user["role"])
    refresh = issue_refresh_token(connection, user["id"], request)
    set_session_cookies(response, access, refresh, remember=remember)


# ---------------- REGISTER ----------------

@router.post("/register")
def register(data: RegisterRequest, request: Request, response: Response):
    register_limiter.check(f"register:{client_ip(request)}")

    name = " ".join(data.name.split())
    email = data.email.strip().lower()

    if len(name) < 2:
        raise HTTPException(status_code=400, detail="Please enter a valid name.")

    if not EMAIL_RE.fullmatch(email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    validate_password_strength(data.password, email=email, name=name)

    password_hash = hash_password(data.password)
    now = to_iso(utcnow())

    try:
        with get_connection() as connection:
            cursor = connection.execute(
                """
                INSERT INTO users
                (name, email, password_hash, created_at, password_changed_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (name, email, password_hash, now, now),
            )
            user_id = cursor.lastrowid
            user = connection.execute(
                "SELECT id, name, email, role FROM users WHERE id = ?", (user_id,)
            ).fetchone()
            start_session(response, request, connection, user)
    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists.",
        )

    audit("register", request, user_id)

    return {
        "success": True,
        "message": "Account created successfully.",
        "user": public_user(user),
    }


# ---------------- LOGIN ----------------

@router.post("/login")
def login(data: LoginRequest, request: Request, response: Response):
    login_limiter.check(f"login:{client_ip(request)}")

    email = data.email.strip().lower()

    with get_connection() as connection:
        user = connection.execute(
            """
            SELECT id, name, email, role, is_active, password_hash,
                   failed_attempts, locked_until
            FROM users WHERE email = ?
            """,
            (email,),
        ).fetchone()

    # Account lockout check
    if user:
        locked_until = from_iso(user["locked_until"])
        if locked_until and locked_until > utcnow():
            remaining = int((locked_until - utcnow()).total_seconds()) + 1
            audit("login_blocked_locked", request, user["id"])
            raise HTTPException(
                status_code=429,
                detail="Too many failed attempts. Try again later.",
                headers={"Retry-After": str(remaining)},
            )

    # Always run one scrypt verification so timing doesn't reveal if the email exists.
    valid = verify_password(
        data.password, user["password_hash"] if user else DUMMY_HASH
    )

    if not user or not valid:
        if user:
            with get_connection() as connection:
                attempts = user["failed_attempts"] + 1
                locked_until = None
                if attempts >= MAX_FAILED_ATTEMPTS:
                    locked_until = to_iso(utcnow() + timedelta(minutes=LOCKOUT_MINUTES))
                    attempts = 0
                connection.execute(
                    "UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?",
                    (attempts, locked_until, user["id"]),
                )
            audit("login_failed", request, user["id"])
        else:
            audit("login_failed_unknown_email", request, detail=email[:254])
        raise HTTPException(status_code=401, detail="Incorrect email or password.")

    if not user["is_active"]:
        audit("login_disabled_account", request, user["id"])
        raise HTTPException(status_code=403, detail="This account is disabled.")

    with get_connection() as connection:
        connection.execute(
            """
            UPDATE users
            SET failed_attempts = 0, locked_until = NULL, last_login_at = ?
            WHERE id = ?
            """,
            (to_iso(utcnow()), user["id"]),
        )
        # Transparently upgrade old / weaker hashes
        if needs_rehash(user["password_hash"]):
            connection.execute(
                "UPDATE users SET password_hash = ? WHERE id = ?",
                (hash_password(data.password), user["id"]),
            )
        purge_expired_tokens(connection)
        start_session(
            response,
            request,
            connection,
            user,
            remember=data.remember_me,
        )

    audit("login_success", request, user["id"])

    return {
        "success": True,
        "message": "Login successful.",
        "user": public_user(user),
    }


# ---------------- REFRESH (token rotation) ----------------

def expired_response(message: str) -> JSONResponse:
    # Cookies set on the injected Response are dropped when an HTTPException is
    # raised, so failures that must clear cookies return a response directly.
    result = JSONResponse(status_code=401, content={"detail": message})
    clear_session_cookies(result)
    return result


@router.post("/refresh", dependencies=[Depends(verify_csrf)])
def refresh(request: Request, response: Response):
    refresh_limiter.check(f"refresh:{client_ip(request)}")

    raw = request.cookies.get(REFRESH_COOKIE)
    if not raw:
        raise HTTPException(status_code=401, detail="Please log in first.")

    expired_message = "Session expired. Please log in again."
    token_hash = sha256_hex(raw)

    reuse_detected = False
    user_id_for_audit = None

    with get_connection() as connection:
        row = connection.execute(
            "SELECT * FROM refresh_tokens WHERE token_hash = ?", (token_hash,)
        ).fetchone()

        if not row:
            return expired_response(expired_message)

        user_id_for_audit = row["user_id"]

        if row["revoked_at"]:
            # A rotated/revoked token was presented again: assume theft and
            # kill every token in that login family.
            revoke_family(connection, row["family_id"])
            reuse_detected = True
        elif from_iso(row["expires_at"]) <= utcnow():
            pass
        else:
            user = connection.execute(
                "SELECT id, name, email, role, is_active FROM users WHERE id = ?",
                (row["user_id"],),
            ).fetchone()

            if not user or not user["is_active"]:
                revoke_family(connection, row["family_id"])
            else:
                connection.execute(
                    "UPDATE refresh_tokens SET revoked_at = ? WHERE id = ?",
                    (to_iso(utcnow()), row["id"]),
                )
                new_refresh = issue_refresh_token(
                    connection, user["id"], request, family_id=row["family_id"]
                )
                access = create_access_token(user["id"], user["email"], user["role"])
                remember = request.cookies.get(REMEMBER_COOKIE, "true") == "true"
                set_session_cookies(response, access, new_refresh, remember=remember)
                return {"success": True, "user": public_user(user)}

    if reuse_detected:
        audit("refresh_reuse_detected", request, user_id_for_audit)

    # Failure path: the DB changes above were committed on context exit.
    return expired_response(expired_message)


# ---------------- CURRENT USER ----------------

@router.get("/me")
def get_me(user: dict = Depends(get_current_user)):
    return {"success": True, "user": user}


# ---------------- CHANGE PASSWORD ----------------

@router.post("/change-password", dependencies=[Depends(verify_csrf)])
def change_password(
    data: ChangePasswordRequest,
    request: Request,
    response: Response,
    current: dict = Depends(get_current_user),
):
    with get_connection() as connection:
        row = connection.execute(
            "SELECT password_hash FROM users WHERE id = ?", (current["id"],)
        ).fetchone()

    if not row or not verify_password(data.current_password, row["password_hash"]):
        audit("change_password_failed", request, current["id"])
        raise HTTPException(status_code=401, detail="Current password is incorrect.")

    if data.new_password == data.current_password:
        raise HTTPException(
            status_code=400,
            detail="New password must be different from the current one.",
        )

    validate_password_strength(data.new_password, email=current["email"])

    # Floor to whole seconds so tokens issued right now (same second) stay valid.
    changed_at = utcnow().replace(microsecond=0)

    with get_connection() as connection:
        connection.execute(
            "UPDATE users SET password_hash = ?, password_changed_at = ? WHERE id = ?",
            (hash_password(data.new_password), to_iso(changed_at), current["id"]),
        )
        # Sign out every other device, then start a fresh session for this one.
        revoke_all_for_user(connection, current["id"])
        remember = request.cookies.get(REMEMBER_COOKIE, "true") == "true"
        start_session(response, request, connection, current, remember=remember)

    audit("change_password", request, current["id"])

    return {"success": True, "message": "Password updated. Other sessions were signed out."}


# ---------------- LOGOUT ----------------

@router.post("/logout")
def logout(request: Request, response: Response):
    raw = request.cookies.get(REFRESH_COOKIE)
    user_id = None

    if raw:
        with get_connection() as connection:
            row = connection.execute(
                "SELECT user_id, family_id FROM refresh_tokens WHERE token_hash = ?",
                (sha256_hex(raw),),
            ).fetchone()
            if row:
                user_id = row["user_id"]
                revoke_family(connection, row["family_id"])

    clear_session_cookies(response)
    audit("logout", request, user_id)

    return {"success": True, "message": "Logged out successfully."}


@router.post("/logout-all", dependencies=[Depends(verify_csrf)])
def logout_all(
    request: Request,
    response: Response,
    current: dict = Depends(get_current_user),
):
    with get_connection() as connection:
        revoke_all_for_user(connection, current["id"])
        # Invalidate any access tokens that are still within their 15 minutes.
        connection.execute(
            "UPDATE users SET password_changed_at = ? WHERE id = ?",
            (to_iso(utcnow().replace(microsecond=0) + timedelta(seconds=1)), current["id"]),
        )

    clear_session_cookies(response)
    audit("logout_all", request, current["id"])

    return {"success": True, "message": "Logged out of all devices."}
