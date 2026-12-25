"""Unit tests for profile schemas, transcript CSV parser, and profile routes (SPEC-003)."""

import uuid
from datetime import UTC, datetime
from types import SimpleNamespace

import pytest
from httpx import ASGITransport, AsyncClient
from pydantic import ValidationError

from app.auth.dependencies import get_current_user
from app.db.session import get_session
from app.main import app
from app.modules.profile.schemas import ProfileInput, ProfileResponse
from app.modules.profile.service import parse_transcript_csv, parse_transcript_pdf


def _sample_courses() -> list[SimpleNamespace]:
    return [
        SimpleNamespace(
            id=uuid.uuid4(),
            code="MK-SO",
            name="Sistem Operasi",
            semester=3,
            description="OS",
            is_mappable=True,
        ),
        SimpleNamespace(
            id=uuid.uuid4(),
            code="MK-BD",
            name="Basis Data",
            semester=3,
            description="DB",
            is_mappable=True,
        ),
        SimpleNamespace(
            id=uuid.uuid4(),
            code="MK-AG",
            name="Pendidikan Agama",
            semester=1,
            description="Non-IT",
            is_mappable=False,
        ),
    ]


class _ScalarResult:
    def __init__(self, items: list[object]) -> None:
        self._items = items

    def scalars(self) -> "_ScalarResult":
        return self

    def all(self) -> list[object]:
        return self._items


class _FakeDB:
    def __init__(self, courses: list[object]) -> None:
        self._courses = courses
        self.committed = False

    async def execute(self, _stmt: object) -> _ScalarResult:
        return _ScalarResult(self._courses)

    async def commit(self) -> None:
        self.committed = True


def test_parse_transcript_csv_valid_and_case_insensitive() -> None:
    courses = _sample_courses()
    csv_text = "nama_matkul,nilai,semester\nsistem operasi,ab,3\nMK-AG,A,1\n"
    valid, invalid = parse_transcript_csv(csv_text, courses)
    assert len(valid) == 2
    assert invalid == []
    assert valid[0].course_id == courses[0].id
    assert valid[0].grade_letter == "AB"
    assert valid[1].course_id == courses[2].id


def test_parse_transcript_csv_rejects_empty_and_wrong_delimiter() -> None:
    courses = _sample_courses()
    with pytest.raises(ValueError, match="empty"):
        parse_transcript_csv("   \n", courses)
    with pytest.raises(ValueError, match="nama_matkul"):
        parse_transcript_csv("nama_matkul;nilai;semester\nSistem Operasi;A;3\n", courses)


def test_parse_transcript_csv_marks_invalid_rows_with_suggestions() -> None:
    courses = _sample_courses()
    csv_text = (
        "nama_matkul,nilai,semester\n"
        "Sistem Operasi,A,3\n"
        "Sistem Operasii,A,3\n"
        "Basis Data,Z,3\n"
        "Basis Data,B,9\n"
    )
    valid, invalid = parse_transcript_csv(csv_text, courses)
    assert len(valid) == 1
    assert len(invalid) == 3
    assert invalid[0].line == 3
    assert "Sistem Operasi" in invalid[0].suggestions
    assert "Invalid grade" in invalid[1].reason
    assert "between 1 and 8" in invalid[2].reason


def test_profile_input_requires_consent_and_response_maps_orm() -> None:
    with pytest.raises(ValidationError):
        ProfileInput(
            semester=4,
            hours_per_week=10,
            internship_target="Semester 6",
            budget_pref="free",
            consent=False,
        )

    orm_profile = SimpleNamespace(
        display_name="Budi",
        semester=4,
        interests=["cloud"],
        current_skills=["python"],
        hours_per_week=10,
        internship_target="Semester 6",
        budget_pref="free",
        work_style=None,
        consent_at=datetime.now(UTC),
    )
    resp = ProfileResponse.model_validate(orm_profile)
    assert resp.consent is True
    assert resp.display_name == "Budi"


async def test_profile_and_transcript_require_auth() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        assert (await ac.get("/api/v1/profile")).status_code == 401
        assert (await ac.get("/api/v1/transcript")).status_code == 401


async def test_transcript_import_dry_run_preview_does_not_commit() -> None:
    courses = _sample_courses()
    fake_db = _FakeDB(courses)
    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(
        id=uuid.uuid4(), role="student", is_active=True
    )
    app.dependency_overrides[get_session] = lambda: fake_db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
            csv_bytes = b"nama_matkul,nilai,semester\nSistem Operasi,A,3\nTypo Matkul,B,3\n"
            resp = await ac.post(
                "/api/v1/transcript/import?dry_run=true",
                files={"file": ("transkrip.csv", csv_bytes, "text/csv")},
            )
            assert resp.status_code == 200
            body = resp.json()
            assert body["dry_run"] is True
            assert body["saved_count"] == 0
            assert len(body["valid"]) == 1
            assert len(body["invalid"]) == 1
            assert fake_db.committed is False
    finally:
        app.dependency_overrides.clear()


def test_parse_transcript_pdf_extracts_courses_and_grades(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake_page = SimpleNamespace(
        extract_text=lambda: "1. MK-SO Sistem Operasi 3 AB\n2. Basis Data 3 A\n"
    )
    monkeypatch.setattr(
        "app.modules.profile.service.PdfReader",
        lambda _stream: SimpleNamespace(pages=[fake_page]),
    )
    courses = _sample_courses()
    valid, invalid = parse_transcript_pdf(b"%PDF-1.4 fake", courses)
    assert invalid == []
    assert len(valid) == 2
    assert valid[0].grade_letter == "AB"
    assert valid[1].grade_letter == "A"
