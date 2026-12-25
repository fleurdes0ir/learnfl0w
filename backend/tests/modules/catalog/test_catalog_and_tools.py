"""Unit tests for catalog career_path resolution, admin RBAC, and internal tools."""

import uuid
from datetime import date
from types import SimpleNamespace

import pytest
from httpx import ASGITransport, AsyncClient

from app.auth.dependencies import get_current_user
from app.core.config import Settings
from app.db.session import get_session
from app.main import app
from app.modules.catalog.service import CatalogService


class _ScalarResult:
    def __init__(self, items: list[object]) -> None:
        self._items = items

    def scalar_one_or_none(self) -> object:
        return self._items[0] if self._items else None

    def scalars(self) -> "_ScalarResult":
        return self

    def all(self) -> list[object]:
        return self._items


class _FakeDB:
    def __init__(self, items: list[object]) -> None:
        self._items = items
        self.calls = 0

    async def execute(self, _stmt: object) -> _ScalarResult:
        self.calls += 1
        return _ScalarResult(self._items)


async def test_resolve_career_path_id_by_uuid_and_code() -> None:
    raw_id = uuid.uuid4()
    db = _FakeDB([raw_id])
    svc = CatalogService(db)

    assert await svc.resolve_career_path_id(str(raw_id)) == raw_id
    assert db.calls == 0

    assert await svc.resolve_career_path_id("CP-01") == raw_id
    assert db.calls == 1


async def test_list_certifications_unknown_code_returns_empty() -> None:
    db = _FakeDB([])
    items, total = await CatalogService(db).list_certifications(career_path="CP-MISSING")
    assert items == []
    assert total == 0


async def test_internal_tools_auth_and_orm_serialization(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        "app.api.internal_tools.get_settings",
        lambda: Settings(internal_tool_token="secret-internal-token"),
    )
    cert_obj = SimpleNamespace(
        id=uuid.uuid4(),
        code="CERT-01",
        name="AWS SAA",
        provider="AWS",
        level="intermediate",
        cost_type="paid",
        url="https://example.com/aws",
        language="en",
        description="Cloud cert",
        last_verified_at=date(2026, 12, 1),
        status="active",
    )
    app.dependency_overrides[get_session] = lambda: _FakeDB([cert_obj])
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
            resp_no_hdr = await ac.get("/internal/tools/certifications")
            assert resp_no_hdr.status_code == 401

            resp_bad = await ac.get(
                "/internal/tools/certifications",
                headers={"X-Internal-Token": "wrong"},
            )
            assert resp_bad.status_code == 401

            resp_ok = await ac.get(
                "/internal/tools/certifications",
                headers={"X-Internal-Token": "secret-internal-token"},
            )
            assert resp_ok.status_code == 200
            data = resp_ok.json()
            assert len(data) == 1
            assert data[0]["code"] == "CERT-01"
    finally:
        app.dependency_overrides.clear()


async def test_admin_catalog_rejects_student_role() -> None:
    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(
        id=uuid.uuid4(), role="student", is_active=True
    )
    app.dependency_overrides[get_session] = lambda: _FakeDB([])
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
            resp = await ac.get("/api/v1/admin/catalog/certification")
            assert resp.status_code == 403
    finally:
        app.dependency_overrides.clear()
