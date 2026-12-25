"""Unit tests for auth utilities, RBAC, login limiter, refresh rotation, and JWT guard."""

import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.auth.dependencies import get_current_user, require_role
from app.auth.utils import (
    create_access_token,
    create_refresh_token,
    hash_password,
    verify_password,
    verify_token,
)
from app.core.config import Settings
from app.main import create_app
from app.modules.accounts.service import (
    _FAILED_LOGINS,
    AuthService,
    TooManyAttemptsError,
    _clear_failed_logins,
    _prune_and_check_login_limit,
    _record_failed_login,
)


class _ScalarResult:
    def __init__(self, value: object) -> None:
        self._value = value

    def scalars(self) -> "_ScalarResult":
        return self

    def one_or_none(self) -> object:
        return self._value

    def scalar_one_or_none(self) -> object:
        return self._value


class _FakeSession:
    def __init__(self, execute_results: list[object]) -> None:
        self._results = list(execute_results)
        self.executed: list[object] = []
        self.added: list[object] = []
        self.committed = False

    async def execute(self, stmt: object) -> _ScalarResult:
        self.executed.append(stmt)
        val = self._results.pop(0) if self._results else None
        return _ScalarResult(val)

    def add(self, obj: object) -> None:
        self.added.append(obj)

    async def commit(self) -> None:
        self.committed = True


def test_password_and_jwt_roundtrip() -> None:
    hashed = hash_password("strong-pass-123")
    assert verify_password("strong-pass-123", hashed)
    assert not verify_password("wrong-pass", hashed)

    access = create_access_token("user-1", "student")
    assert verify_token(access, "access")["sub"] == "user-1"
    assert verify_token(access, "refresh") is None

    refresh, token_hash = create_refresh_token("user-1")
    assert len(token_hash) == 64
    assert verify_token(refresh, "refresh")["sub"] == "user-1"


async def test_require_role_checks_student_and_admin() -> None:
    admin_check = require_role("admin")
    student = SimpleNamespace(role="student")
    admin = SimpleNamespace(role="admin")

    assert await admin_check(admin) is admin
    with pytest.raises(HTTPException) as exc:
        await admin_check(student)
    assert exc.value.status_code == 403

    student_check = require_role("student")
    assert await student_check(student) is student
    assert await student_check(admin) is admin


def test_login_rate_limiter_blocks_and_clears() -> None:
    _FAILED_LOGINS.clear()
    email = "student@example.com"
    _record_failed_login(email)
    _record_failed_login(email)
    _prune_and_check_login_limit(email, max_attempts=3, window_seconds=900)

    _record_failed_login(email)
    with pytest.raises(TooManyAttemptsError):
        _prune_and_check_login_limit(email, max_attempts=3, window_seconds=900)

    _clear_failed_logins(email)
    _prune_and_check_login_limit(email, max_attempts=3, window_seconds=900)
    _FAILED_LOGINS.clear()


async def test_refresh_rotates_active_token() -> None:
    user_id = uuid.uuid4()
    rt = SimpleNamespace(
        user_id=user_id,
        revoked_at=None,
        expires_at=datetime.now(UTC) + timedelta(days=1),
    )
    user = SimpleNamespace(id=user_id, role="student", is_active=True)
    session = _FakeSession([rt, user])

    access, new_refresh = await AuthService(session).refresh("raw-refresh-token")
    assert access and new_refresh
    assert rt.revoked_at is not None
    assert session.committed is True
    assert len(session.added) == 1


async def test_refresh_revoked_token_revokes_all_sessions() -> None:
    user_id = uuid.uuid4()
    rt = SimpleNamespace(
        user_id=user_id,
        revoked_at=datetime.now(UTC) - timedelta(minutes=5),
        expires_at=datetime.now(UTC) + timedelta(days=1),
    )
    session = _FakeSession([rt, None])

    with pytest.raises(ValueError, match="Token reuse detected"):
        await AuthService(session).refresh("stolen-token")
    assert len(session.executed) == 2
    assert session.committed is True


def test_create_app_rejects_default_jwt_outside_local(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        "app.main.get_settings",
        lambda: Settings(app_env="cloud", jwt_secret="change-me-change-me"),
    )
    with pytest.raises(RuntimeError, match="JWT_SECRET"):
        create_app()


async def test_get_current_user_invalid_token() -> None:
    creds = SimpleNamespace(credentials="not-a-jwt")
    session = _FakeSession([])
    with pytest.raises(HTTPException) as exc:
        await get_current_user(creds, session)  # type: ignore[arg-type]
    assert exc.value.status_code == 401
    assert exc.value.detail == "Invalid or expired token"


async def test_get_current_user_missing_sub(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.auth.dependencies.verify_token", lambda *_a, **_k: {"type": "access"})
    creds = SimpleNamespace(credentials="tok")
    session = _FakeSession([])
    with pytest.raises(HTTPException) as exc:
        await get_current_user(creds, session)  # type: ignore[arg-type]
    assert exc.value.status_code == 401
    assert exc.value.detail == "Invalid token payload"


async def test_get_current_user_not_found_and_inactive() -> None:
    token = create_access_token("u-1", "student")
    creds = SimpleNamespace(credentials=token)

    with pytest.raises(HTTPException) as exc_missing:
        await get_current_user(creds, _FakeSession([None]))  # type: ignore[arg-type]
    assert exc_missing.value.status_code == 401
    assert exc_missing.value.detail == "User not found or inactive"

    inactive_user = SimpleNamespace(id="u-1", role="student", is_active=False)
    with pytest.raises(HTTPException) as exc_inactive:
        await get_current_user(creds, _FakeSession([inactive_user]))  # type: ignore[arg-type]
    assert exc_inactive.value.status_code == 401
    assert exc_inactive.value.detail == "User not found or inactive"


async def test_get_current_user_returns_active_user() -> None:
    token = create_access_token("u-2", "student")
    creds = SimpleNamespace(credentials=token)
    active_user = SimpleNamespace(id="u-2", role="student", is_active=True)

    user = await get_current_user(creds, _FakeSession([active_user]))  # type: ignore[arg-type]
    assert user is active_user
