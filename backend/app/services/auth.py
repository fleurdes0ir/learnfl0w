"""Auth service layer."""

import hashlib
import time
from collections import deque
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.utils import create_access_token, create_refresh_token, hash_password, verify_password
from app.core.config import get_settings
from app.models.user import RefreshToken, User

# shortcut: in-memory per-instance login limiter, move to DB/Redis before multi-instance Cloud Run
_FAILED_LOGINS: dict[str, deque[float]] = {}


class TooManyAttemptsError(Exception):
    """Raised when login attempts exceed the configured window."""


def _prune_and_check_login_limit(email: str, max_attempts: int, window_seconds: int) -> None:
    attempts = _FAILED_LOGINS.get(email)
    if not attempts:
        return
    cutoff = time.monotonic() - window_seconds
    while attempts and attempts[0] < cutoff:
        attempts.popleft()
    if not attempts:
        _FAILED_LOGINS.pop(email, None)
        return
    if len(attempts) >= max_attempts:
        raise TooManyAttemptsError("Too many login attempts. Try again later.")


def _record_failed_login(email: str) -> None:
    _FAILED_LOGINS.setdefault(email, deque()).append(time.monotonic())


def _clear_failed_logins(email: str) -> None:
    _FAILED_LOGINS.pop(email, None)


class AuthService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.settings = get_settings()

    async def register(self, email: str, password: str) -> tuple[User, str, str]:
        """Register new user and return (user, access_token, refresh_token)."""
        from datetime import timedelta

        # Check if email exists
        result = await self.session.execute(select(User).where(User.email == email.lower()))
        if result.scalar_one_or_none():
            raise ValueError("Email already registered")

        # Determine role from ADMIN_EMAILS
        role = "student"
        if email.lower() in [
            e.strip().lower() for e in self.settings.admin_emails.split(",") if e.strip()
        ]:
            role = "admin"

        # Create user
        user = User(
            email=email.lower(),
            password_hash=hash_password(password),
            role=role,
        )
        self.session.add(user)
        await self.session.commit()
        await self.session.refresh(user)

        # Create tokens
        access_token = create_access_token(str(user.id), user.role)
        refresh_token, token_hash = create_refresh_token(str(user.id))

        # Store refresh token
        rt = RefreshToken(
            user_id=user.id,
            token_hash=token_hash,
            expires_at=datetime.now(UTC) + timedelta(days=self.settings.refresh_ttl_days),
        )
        self.session.add(rt)
        await self.session.commit()

        return user, access_token, refresh_token

    async def login(self, email: str, password: str) -> tuple[User, str, str]:
        """Login and return (user, access_token, refresh_token)."""
        email_key = email.lower()
        _prune_and_check_login_limit(
            email_key,
            self.settings.login_max_attempts,
            self.settings.login_window_minutes * 60,
        )

        result = await self.session.execute(select(User).where(User.email == email_key))
        user = result.scalar_one_or_none()

        if not user or not user.is_active or not verify_password(password, user.password_hash):
            _record_failed_login(email_key)
            raise ValueError("Invalid credentials")

        _clear_failed_logins(email_key)

        # Create tokens
        access_token = create_access_token(str(user.id), user.role)
        refresh_token, token_hash = create_refresh_token(str(user.id))

        # Store refresh token
        rt = RefreshToken(
            user_id=user.id,
            token_hash=token_hash,
            expires_at=datetime.now(UTC) + timedelta(days=self.settings.refresh_ttl_days),
        )
        self.session.add(rt)
        await self.session.commit()

        return user, access_token, refresh_token

    async def refresh(self, refresh_token: str) -> tuple[str, str]:
        """Rotate refresh token. Return (new_access_token, new_refresh_token)."""
        token_hash = hashlib.sha256(refresh_token.encode()).hexdigest()

        # Find token
        result = await self.session.execute(
            select(RefreshToken).where(RefreshToken.token_hash == token_hash)
        )
        rt = result.scalars().one_or_none()

        if not rt:
            raise ValueError("Invalid or expired refresh token")

        if rt.revoked_at is not None:
            # Token reuse detected - revoke all active tokens for this user
            await self.session.execute(
                update(RefreshToken)
                .where(RefreshToken.user_id == rt.user_id, RefreshToken.revoked_at.is_(None))
                .values(revoked_at=datetime.now(UTC))
            )
            await self.session.commit()
            raise ValueError("Token reuse detected. All sessions revoked.")

        if rt.expires_at < datetime.now(UTC):
            raise ValueError("Invalid or expired refresh token")

        # Revoke old token
        rt.revoked_at = datetime.now(UTC)

        # Get user
        result = await self.session.execute(select(User).where(User.id == rt.user_id))
        user = result.scalars().one_or_none()
        if not user or not user.is_active:  # type: ignore
            raise ValueError("User not found or inactive")

        # Create new tokens
        access_token = create_access_token(str(user.id), user.role)  # type: ignore
        new_refresh_token, new_token_hash = create_refresh_token(str(user.id))

        new_rt = RefreshToken(
            user_id=user.id,
            token_hash=new_token_hash,
            expires_at=datetime.now(UTC) + timedelta(days=self.settings.refresh_ttl_days),
        )
        self.session.add(new_rt)
        await self.session.commit()

        return access_token, new_refresh_token

    async def logout(self, refresh_token: str) -> None:
        """Revoke refresh token."""
        token_hash = hashlib.sha256(refresh_token.encode()).hexdigest()
        await self.session.execute(
            update(RefreshToken)
            .where(RefreshToken.token_hash == token_hash)
            .values(revoked_at=datetime.now(UTC))
        )
        await self.session.commit()

    async def delete_account(self, user_id: str) -> None:
        """Delete user account and all related data."""
        await self.session.execute(delete(User).where(User.id == user_id))
        await self.session.commit()
