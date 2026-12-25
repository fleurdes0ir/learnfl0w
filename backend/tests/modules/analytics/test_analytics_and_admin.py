"""Unit tests for analytics privacy, k-anonymity, CSV export, and admin RBAC (SPEC-008/009)."""

import uuid
from datetime import date
from types import SimpleNamespace

from httpx import ASGITransport, AsyncClient

from app.auth.dependencies import get_current_user
from app.db.session import get_session
from app.main import app
from app.modules.analytics.schemas import TopCareerPathItem, TrendReport, WeeklyTrendItem
from app.modules.analytics.service import (
    compute_p95,
    filter_k_anonymous,
    pseudonymize_user_id,
    sanitize_event_payload,
    trends_to_csv,
)


def test_pseudonymize_user_id_is_stable_and_hides_raw_uuid() -> None:
    uid = uuid.uuid4()
    p1 = pseudonymize_user_id(uid, "secret-key")
    p2 = pseudonymize_user_id(uid, "secret-key")
    p3 = pseudonymize_user_id(uid, "other-key")
    assert p1 == p2
    assert p1 != p3
    assert len(p1) == 64
    assert str(uid) not in p1


def test_sanitize_event_payload_strips_pii_and_message_content() -> None:
    cleaned = sanitize_event_payload(
        {
            "entity_type": "certification",
            "code": "CERT-01",
            "content": "Halo rahasia",
            "email": "mhs@kampus.ac.id",
            "token": "jwt-xyz",
        }
    )
    assert cleaned == {"entity_type": "certification", "code": "CERT-01"}


def test_filter_k_anonymous_hides_segments_below_five() -> None:
    rows = [
        TopCareerPathItem(career_path_code="CP-01", sessions=4),
        TopCareerPathItem(career_path_code="CP-05", sessions=5),
        TopCareerPathItem(career_path_code="CP-02", sessions=12),
    ]
    kept = filter_k_anonymous(rows, lambda r: r.sessions)
    assert [r.career_path_code for r in kept] == ["CP-05", "CP-02"]


def test_compute_p95_and_trends_csv() -> None:
    assert compute_p95([]) == 0
    assert compute_p95([42]) == 42
    assert compute_p95(list(range(1, 21))) == 19

    report = TrendReport(
        top_career_paths=[TopCareerPathItem(career_path_code="CP-05", sessions=6)],
        weekly_trend=[
            WeeklyTrendItem(week=date(2026, 12, 7), career_path_code="CP-05", sessions=6)
        ],
    )
    csv_text = trends_to_csv(report)
    assert "section,key,subkey,value" in csv_text
    assert "top_career_paths,CP-05,,6" in csv_text
    assert "weekly_trend,2026-12-07,CP-05,6" in csv_text


async def test_events_and_feedback_require_auth() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        resp_ev = await ac.post("/api/v1/events", json={"event_type": "roadmap_view"})
        assert resp_ev.status_code == 401
        assert (
            await ac.post(
                "/api/v1/feedback",
                json={"target_type": "roadmap", "target_id": str(uuid.uuid4()), "rating": 5},
            )
        ).status_code == 401


async def test_admin_analytics_rejects_student_role() -> None:
    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(
        id=uuid.uuid4(), role="student", is_active=True
    )
    app.dependency_overrides[get_session] = lambda: SimpleNamespace()
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
            assert (await ac.get("/api/v1/admin/analytics/trends")).status_code == 403
            assert (await ac.get("/api/v1/admin/analytics/ops")).status_code == 403
            assert (await ac.get("/api/v1/admin/link-reports")).status_code == 403
    finally:
        app.dependency_overrides.clear()
