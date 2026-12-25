"""Tests for conversation endpoints and service behavior (SPEC-005)."""

import json
import uuid
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.modules.conversations.models import Conversation
from app.modules.conversations.router import create_session
from app.modules.conversations.schemas import ConversationCreate
from app.modules.conversations.service import ConversationService, _rank_paths


@pytest.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac


@pytest.mark.asyncio
async def test_create_session_unauthorized(client: AsyncClient):
    """Cannot create session without auth."""
    resp = await client.post("/api/v1/conversations")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_list_sessions_unauthorized(client: AsyncClient):
    """Cannot list sessions without auth."""
    resp = await client.get("/api/v1/conversations")
    assert resp.status_code == 401


class _FakeResult:
    def __init__(self, items: list[object]) -> None:
        self._items = items

    def scalar(self) -> object:
        return self._items[0] if self._items else 0

    def scalar_one_or_none(self) -> object:
        return self._items[0] if self._items else None

    def scalars(self) -> "_FakeResult":
        return self

    def all(self) -> list[object]:
        return self._items


class _FakeConvDB:
    def __init__(self, results: list[list[object]]) -> None:
        self._results = list(results)
        self.added: list[object] = []

    async def execute(self, _stmt: object) -> _FakeResult:
        return _FakeResult(self._results.pop(0) if self._results else [])

    def add(self, obj: object) -> None:
        self.added.append(obj)

    async def flush(self) -> None:
        return None


async def test_create_session_preloads_profile_slots() -> None:
    profile = SimpleNamespace(
        interests=["cloud", "devops"],
        current_skills=["linux"],
        work_style=None,
        hours_per_week=12,
        internship_target="Semester 6",
        budget_pref="free",
    )
    db = _FakeConvDB([[0], [profile]])
    conv = await ConversationService(db, None, uuid.uuid4()).create_session()
    assert conv.slots["interests"] == ["cloud", "devops"]
    assert conv.slots["hours_per_week"] == 12
    assert "work_style" not in conv.slots


async def test_post_message_stream_persists_messages_and_emits_valid_events() -> None:
    paths = [
        ("CP-01", "Backend Developer", "API dan database"),
        ("CP-05", "Cloud & DevOps Engineer", "Cloud, Docker, Linux"),
    ]
    db = _FakeConvDB([[0], paths])
    conv = Conversation(
        id=uuid.uuid4(),
        user_id=uuid.uuid4(),
        status="active",
        state="collecting",
        slots={"interests": ["cloud"]},
    )
    service = ConversationService(db, None, conv.user_id)
    events = [json.loads(raw) async for raw in service.post_message_stream(conv, "Python")]

    assert len(db.added) == 2
    assert events[-2]["type"] == "slots"
    assert events[-2]["data"]["current_skills"] == ["Python"]
    assert events[-1] == {"type": "done", "data": None}
    assert any(ev["type"] == "token" for ev in events)


async def test_fallback_advances_without_repeating_same_question() -> None:
    paths = [
        ("CP-01", "Backend Developer", "API dan database"),
        ("CP-05", "Cloud & DevOps Engineer", "Cloud, Docker, Linux"),
    ]
    conv = Conversation(
        id=uuid.uuid4(),
        user_id=uuid.uuid4(),
        status="active",
        state="collecting",
        slots={
            "interests": ["cloud"],
            "current_skills": ["linux"],
            "hours_per_week": 10,
            "internship_target": "Semester 6",
            "budget_pref": "free",
        },
    )
    db = _FakeConvDB([[0], paths, [0], paths])
    service = ConversationService(db, None, conv.user_id)

    reply1 = await service.post_message(conv, "Praktik langsung")
    assert conv.state == "summarizing"
    assert "Ringkasan profil" in reply1.content

    reply2 = await service.post_message(conv, "ya")
    assert conv.state == "choosing_path"
    assert "CP-05 (Cloud & DevOps Engineer)" in reply2.content


async def test_create_session_returns_429_when_daily_limit_reached(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def limit_reached(_self: ConversationService) -> Conversation:
        raise ValueError("Max 5 sessions per day")

    monkeypatch.setattr(ConversationService, "create_session", limit_reached)
    db = SimpleNamespace()
    user = SimpleNamespace(id=uuid.uuid4())

    with pytest.raises(HTTPException) as exc_info:
        await create_session(ConversationCreate(), db, user)

    assert exc_info.value.status_code == 429
    assert exc_info.value.detail == "Max 5 sessions per day"


def test_rank_paths_persona_03_selects_data_analyst_first() -> None:
    paths = [
        ("CP-01", "Backend Developer", "Membangun logika sisi server, API, dan basis data."),
        ("CP-02", "Frontend / Web Developer", "Membangun antarmuka web interaktif dan responsif."),
        ("CP-03", "Data Analyst", "Mengolah dan menganalisis data untuk keputusan bisnis."),
        ("CP-07", "Cybersecurity Analyst", "Melindungi sistem dan data dari ancaman siber."),
        ("CP-08", "IoT Engineer", "Solusi perangkat terhubung dari sensor hingga platform data."),
    ]
    persona_03_slots: dict[str, object] = {
        "interests": ["data analytics", "sql", "visualisasi"],
        "current_skills": ["SQL", "Excel"],
    }
    ranked = _rank_paths(paths, persona_03_slots)
    assert ranked[0][0] == "CP-03"


def test_rank_paths_bilingual_indonesian_and_english_terms() -> None:
    paths = [
        ("CP-01", "Backend Developer", "Membangun logika sisi server, API, dan basis data."),
        ("CP-06", "Network Engineer", "Merancang dan memelihara infrastruktur jaringan."),
        ("CP-07", "Cybersecurity Analyst", "Melindungi sistem dan data dari ancaman siber."),
        ("CP-10", "QA / Software Tester", "Menjamin kualitas perangkat lunak lewat pengujian."),
    ]
    assert _rank_paths(paths, {"interests": ["keamanan siber", "pentesting"]})[0][0] == "CP-07"
    assert _rank_paths(paths, {"current_skills": ["Cisco", "subnetting"]})[0][0] == "CP-06"
    assert _rank_paths(paths, {"interests": ["kualitas perangkat lunak"]})[0][0] == "CP-10"
