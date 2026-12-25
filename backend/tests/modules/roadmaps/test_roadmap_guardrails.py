"""Unit tests for roadmap validator guardrails, template fallback, and routes (SPEC-006)."""

import json
import uuid
from datetime import UTC, datetime
from types import SimpleNamespace

import pytest
from httpx import ASGITransport, AsyncClient

from app.ai.guardrails.roadmap import validate_roadmap
from app.ai.langflow.client import LangflowUnavailableError, RunResult
from app.ai.models import AiRun
from app.ai.schemas.roadmap import (
    RoadmapAssumptions,
    RoadmapContent,
    RoadmapEdge,
    RoadmapNode,
    RoadmapStage,
)
from app.main import app
from app.modules.roadmaps.service import RoadmapService, build_template_roadmap


def _base_roadmap(
    *,
    nodes: list[RoadmapNode] | None = None,
    edges: list[RoadmapEdge] | None = None,
    summary: str = "Roadmap belajar terkurasi untuk mahasiswa IT.",
) -> RoadmapContent:
    default_nodes = [
        RoadmapNode(
            id="N1",
            type="course",
            stage_id="S1",
            ref_id="MK-SO",
            label="Sistem Operasi",
            status="completed",
            grade="A",
        ),
        RoadmapNode(
            id="N2",
            type="material",
            stage_id="S1",
            ref_id="MAT-01",
            label="Linux Basics",
            cost_type="free",
        ),
        RoadmapNode(
            id="N3",
            type="certification",
            stage_id="S2",
            ref_id="CERT-01",
            label="Cloud Cert",
            reason="Sertifikasi opsional (berbayar) untuk validasi.",
            cost_type="paid",
        ),
    ]
    default_edges = [
        RoadmapEdge(from_node="N1", to="N2", relation="prerequisite"),
        RoadmapEdge(from_node="N2", to="N3", relation="recommended_next"),
    ]
    return RoadmapContent(
        schema_version="1.0",
        career_path_code="CP-05",
        summary=summary,
        assumptions=RoadmapAssumptions(
            hours_per_week=10, internship_target="Semester 6", budget="free"
        ),
        stages=[
            RoadmapStage(id="S1", title="Fondasi", order=1, estimated_weeks=4),
            RoadmapStage(id="S2", title="Sertifikasi", order=2, estimated_weeks=4),
        ],
        nodes=nodes if nodes is not None else default_nodes,
        edges=edges if edges is not None else default_edges,
    )


def _allowed_refs() -> dict[str, set[str]]:
    return {
        "course": {"MK-SO"},
        "material": {"MAT-01"},
        "certification": {"CERT-01"},
    }


def test_validate_roadmap_accepts_valid_dag() -> None:
    roadmap = _base_roadmap()
    errors = validate_roadmap(roadmap, _allowed_refs(), {"MK-SO": "A"}, "free")
    assert errors == []


def test_validate_roadmap_rejects_cycle_and_orphan() -> None:
    cycle_edges = [
        RoadmapEdge(from_node="N1", to="N2", relation="prerequisite"),
        RoadmapEdge(from_node="N2", to="N1", relation="prerequisite"),
    ]
    errors = validate_roadmap(
        _base_roadmap(edges=cycle_edges), _allowed_refs(), {"MK-SO": "A"}, "free"
    )
    assert any("cycle" in e.lower() for e in errors)
    assert any("orphan" in e.lower() for e in errors)


def test_validate_roadmap_rejects_hallucinated_ref_id_and_uncompleted_course() -> None:
    bad_nodes = [
        RoadmapNode(
            id="N1",
            type="course",
            stage_id="S1",
            ref_id="MK-SO",
            label="Sistem Operasi",
            status="not_taken",
        ),
        RoadmapNode(
            id="N2",
            type="material",
            stage_id="S1",
            ref_id="MAT-FAKE",
            label="Fake Material",
            cost_type="free",
        ),
    ]
    edges = [RoadmapEdge(from_node="N1", to="N2", relation="recommended_next")]
    errors = validate_roadmap(
        _base_roadmap(nodes=bad_nodes, edges=edges), _allowed_refs(), {"MK-SO": "A"}, "free"
    )
    assert any("MAT-FAKE" in e for e in errors)
    assert any("status='completed'" in e for e in errors)


def test_validate_roadmap_rejects_raw_url_salary_claim_and_unmarked_paid_cert() -> None:
    bad_nodes = [
        RoadmapNode(
            id="N1",
            type="certification",
            stage_id="S2",
            ref_id="CERT-01",
            label="Cloud Cert",
            reason="Cek https://evil.example/cert untuk daftar",
            cost_type="paid",
        )
    ]
    roadmap = _base_roadmap(
        nodes=bad_nodes,
        edges=[],
        summary="Dijamin gaji tinggi setelah lulus program ini.",
    )
    errors = validate_roadmap(roadmap, _allowed_refs(), {}, "free")
    assert any("raw URL" in e for e in errors)
    assert any("guarantee claim" in e for e in errors)
    assert any("berbayar/opsional" in e for e in errors)


def test_build_template_roadmap_passes_validator() -> None:
    cp = SimpleNamespace(id=uuid.uuid4(), code="CP-05", name="Cloud Engineer")
    courses = [SimpleNamespace(code="MK-SO", name="Sistem Operasi", semester=3)]
    mats = [SimpleNamespace(code="MAT-01", title="Docker Intro", cost_type="free")]
    certs = [SimpleNamespace(code="CERT-01", name="AWS SAA", cost_type="paid")]

    content = build_template_roadmap(
        career_path=cp,
        courses=courses,
        materials=mats,
        certifications=certs,
        completed_courses={"MK-SO": "A"},
        hours_per_week=10,
        internship_target="Semester 6",
        budget_pref="free",
    )
    errors = validate_roadmap(content, _allowed_refs(), {"MK-SO": "A"}, "free")
    assert errors == []
    assert "Versi dasar" in content.summary
    assert content.nodes[0].status == "completed"


class _ScalarResult:
    def __init__(self, values: list[object]) -> None:
        self._values = values

    def scalar_one_or_none(self) -> object:
        return self._values[0] if self._values else None

    def scalar(self) -> object:
        return self._values[0] if self._values else None

    def scalars(self) -> "_ScalarResult":
        return self

    def all(self) -> list[object]:
        return self._values


class _FakeRoadmapDB:
    def __init__(self, cp: object, courses: list[object], mats: list[object], certs: list[object]):
        self._results = [
            [cp],  # CareerPath
            [],  # StudentProfile
            [],  # TranscriptEntry
            courses,  # CourseCareerpathMap join
            mats,  # LearningMaterial tagged
            certs,  # Certification tagged
            [0],  # max(version)
        ]
        self.added: list[object] = []

    async def execute(self, _stmt: object) -> _ScalarResult:
        return _ScalarResult(self._results.pop(0) if self._results else [])

    def add(self, obj: object) -> None:
        self.added.append(obj)

    async def flush(self) -> None:
        return None

    async def commit(self) -> None:
        return None

    async def refresh(self, _obj: object) -> None:
        return None


class _FailingLangflow:
    def __init__(self) -> None:
        self.calls = 0
        self.timeouts: list[float | None] = []

    async def run(self, *_args: object, **kwargs: object) -> object:
        self.calls += 1
        timeout = kwargs.get("timeout")
        self.timeouts.append(timeout if isinstance(timeout, (int, float)) else None)
        raise LangflowUnavailableError("down")


async def test_generate_roadmap_falls_back_to_template_when_langflow_down() -> None:
    cp = SimpleNamespace(id=uuid.uuid4(), code="CP-05", name="Cloud Engineer", is_active=True)
    courses = [SimpleNamespace(code="MK-SO", name="Sistem Operasi", semester=3)]
    mats = [SimpleNamespace(code="MAT-01", title="Docker Intro", cost_type="free")]
    certs = [SimpleNamespace(code="CERT-01", name="AWS SAA", cost_type="free")]

    db = _FakeRoadmapDB(cp, courses, mats, certs)
    langflow = _FailingLangflow()
    roadmap = await RoadmapService(db, langflow=langflow).generate_roadmap(uuid.uuid4(), "CP-05")
    assert langflow.calls == 2
    assert langflow.timeouts == [60, 60]
    assert sum(isinstance(item, AiRun) for item in db.added) == 2
    assert roadmap.source == "template"
    assert roadmap.version == 1


async def test_roadmaps_endpoints_require_auth() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        assert (await ac.get("/api/v1/roadmaps")).status_code == 401
        assert (
            await ac.post("/api/v1/roadmaps", json={"career_path_code": "CP-05"})
        ).status_code == 401


def _wrap_run_result(content: RoadmapContent, variant: str = "vertex") -> RunResult:
    raw = json.dumps(content.model_dump(by_alias=True))
    payload = {"outputs": [{"outputs": [{"results": {"message": {"text": raw}}}]}]}
    return RunResult(variant=variant, payload=payload, fallback_used=False)


class _ScriptedLangflow:
    def __init__(self, responses: list[RunResult]) -> None:
        self._responses = list(responses)
        self.payloads: list[dict[str, object]] = []
        self.timeouts: list[object] = []

    async def run(self, _flow: str, input_value: str, _sid: str, **kwargs: object) -> RunResult:
        self.payloads.append(json.loads(input_value))
        self.timeouts.append(kwargs.get("timeout"))
        return self._responses.pop(0)


class _MultiFakeDB:
    def __init__(self, results: list[list[object]]) -> None:
        self._results = list(results)
        self.added: list[object] = []
        self.deleted: list[object] = []
        self.committed = False

    async def execute(self, _stmt: object) -> _ScalarResult:
        return _ScalarResult(self._results.pop(0) if self._results else [])

    def add(self, obj: object) -> None:
        self.added.append(obj)

    async def delete(self, obj: object) -> None:
        self.deleted.append(obj)

    async def flush(self) -> None:
        return None

    async def commit(self) -> None:
        self.committed = True

    async def refresh(self, _obj: object) -> None:
        return None


def test_build_template_roadmap_raises_when_no_candidates() -> None:
    cp = SimpleNamespace(id=uuid.uuid4(), code="CP-05", name="Cloud Engineer")
    with pytest.raises(ValueError, match="No active catalog candidates"):
        build_template_roadmap(
            career_path=cp,
            courses=[],
            materials=[],
            certifications=[],
            completed_courses={},
            hours_per_week=10,
            internship_target="Semester 6",
            budget_pref="free",
        )


async def test_generate_roadmap_missing_career_path_raises() -> None:
    db = _MultiFakeDB([[]])
    with pytest.raises(ValueError, match="not found"):
        await RoadmapService(db).generate_roadmap(uuid.uuid4(), "CP-99")


async def test_generate_roadmap_retries_with_feedback_errors_then_succeeds() -> None:
    cp = SimpleNamespace(id=uuid.uuid4(), code="CP-05", name="Cloud Engineer", is_active=True)
    courses = [SimpleNamespace(code="MK-SO", name="Sistem Operasi", semester=3)]
    mats = [SimpleNamespace(code="MAT-01", title="Docker Intro", cost_type="free")]
    certs = [SimpleNamespace(code="CERT-01", name="AWS SAA", cost_type="paid")]
    profile = SimpleNamespace(hours_per_week=12, internship_target="Semester 6", budget_pref="free")
    transcript = SimpleNamespace(course=SimpleNamespace(code="MK-SO"), grade_letter="A")

    bad_roadmap = _base_roadmap(
        nodes=[
            RoadmapNode(
                id="N1",
                type="material",
                stage_id="S1",
                ref_id="MAT-HALLUCINATED",
                label="Fake",
                cost_type="free",
            )
        ],
        edges=[],
    )
    good_roadmap = _base_roadmap()
    langflow = _ScriptedLangflow([_wrap_run_result(bad_roadmap), _wrap_run_result(good_roadmap)])

    db = _MultiFakeDB([[cp], [profile], [transcript], courses, mats, certs, [2]])
    roadmap = await RoadmapService(db, langflow=langflow).generate_roadmap(uuid.uuid4(), "CP-05")

    assert roadmap.source == "ai"
    assert roadmap.version == 3
    assert langflow.timeouts == [60, 60]
    assert langflow.payloads[0]["feedback_errors"] == []
    assert any("MAT-HALLUCINATED" in str(e) for e in langflow.payloads[1]["feedback_errors"])  # type: ignore[union-attr]


async def test_generate_roadmap_two_validation_failures_fall_back_to_template() -> None:
    cp = SimpleNamespace(id=uuid.uuid4(), code="CP-05", name="Cloud Engineer", is_active=True)
    courses = [SimpleNamespace(code="MK-SO", name="Sistem Operasi", semester=3)]
    mats = [SimpleNamespace(code="MAT-01", title="Docker Intro", cost_type="free")]
    certs = [SimpleNamespace(code="CERT-01", name="AWS SAA", cost_type="free")]

    bad_1 = _base_roadmap(
        nodes=[
            RoadmapNode(
                id="N1",
                type="material",
                stage_id="S1",
                ref_id="MAT-BAD-1",
                label="Bad 1",
                cost_type="free",
            )
        ],
        edges=[],
    )
    bad_2 = _base_roadmap(
        nodes=[
            RoadmapNode(
                id="N1",
                type="material",
                stage_id="S1",
                ref_id="MAT-BAD-2",
                label="Bad 2",
                cost_type="free",
            )
        ],
        edges=[],
    )
    langflow = _ScriptedLangflow([_wrap_run_result(bad_1), _wrap_run_result(bad_2)])

    # Exercise catalog fallback branches when career-path-specific queries return empty lists
    db = _MultiFakeDB([[cp], [], [], [], courses, [], mats, [], certs, [0]])
    roadmap = await RoadmapService(db, langflow=langflow).generate_roadmap(uuid.uuid4(), "CP-05")

    assert roadmap.source == "template"
    assert len(langflow.payloads) == 2
    assert any("MAT-BAD-1" in str(e) for e in langflow.payloads[1]["feedback_errors"])  # type: ignore[union-attr]
    assert sum(isinstance(item, AiRun) for item in db.added) == 2


async def test_list_get_progress_and_delete_roadmap() -> None:
    user_id = uuid.uuid4()
    roadmap_id = uuid.uuid4()
    now = datetime.now(UTC)
    content = _base_roadmap().model_dump(by_alias=True)
    fake_roadmap = SimpleNamespace(
        id=roadmap_id,
        version=1,
        source="ai",
        content=content,
        career_path=SimpleNamespace(code="CP-05"),
        progress=[SimpleNamespace(node_id="N1")],
        created_at=now,
    )

    list_db = _MultiFakeDB([[1], [fake_roadmap]])
    page = await RoadmapService(list_db).list_roadmaps(user_id, page=1, page_size=10)
    assert page.total == 1
    assert page.items[0].career_path_code == "CP-05"
    assert page.items[0].source == "ai"

    detail = await RoadmapService(_MultiFakeDB([[fake_roadmap]])).get_roadmap(user_id, roadmap_id)
    assert detail is not None
    assert detail.completed_node_ids == ["N1"]
    assert await RoadmapService(_MultiFakeDB([[]])).get_roadmap(user_id, roadmap_id) is None

    # set_node_progress: missing roadmap, missing node, add new, idempotent existing, delete
    assert (
        await RoadmapService(_MultiFakeDB([[]])).set_node_progress(user_id, roadmap_id, "N1", True)
        is False
    )
    assert (
        await RoadmapService(_MultiFakeDB([[fake_roadmap]])).set_node_progress(
            user_id, roadmap_id, "UNKNOWN", True
        )
        is False
    )
    add_db = _MultiFakeDB([[fake_roadmap], []])
    assert await RoadmapService(add_db).set_node_progress(user_id, roadmap_id, "N1", True) is True
    assert len(add_db.added) == 1
    assert add_db.committed is True

    idem_db = _MultiFakeDB([[fake_roadmap], [SimpleNamespace(node_id="N1")]])
    assert await RoadmapService(idem_db).set_node_progress(user_id, roadmap_id, "N1", True) is True
    assert len(idem_db.added) == 0

    del_prog_db = _MultiFakeDB([[fake_roadmap], []])
    assert (
        await RoadmapService(del_prog_db).set_node_progress(user_id, roadmap_id, "N1", False)
        is True
    )
    assert del_prog_db.committed is True

    # delete_roadmap: not found & found
    assert await RoadmapService(_MultiFakeDB([[]])).delete_roadmap(user_id, roadmap_id) is False
    del_db = _MultiFakeDB([[fake_roadmap]])
    assert await RoadmapService(del_db).delete_roadmap(user_id, roadmap_id) is True
    assert del_db.deleted == [fake_roadmap]
    assert del_db.committed is True
