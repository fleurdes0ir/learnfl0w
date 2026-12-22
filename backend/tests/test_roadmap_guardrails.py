"""Unit tests for roadmap validator guardrails, template fallback, and routes (SPEC-006)."""

import uuid
from types import SimpleNamespace

from httpx import ASGITransport, AsyncClient

from app.ai.guardrails.roadmap import validate_roadmap
from app.ai.langflow.client import LangflowUnavailableError
from app.ai.schemas.roadmap import (
    RoadmapAssumptions,
    RoadmapContent,
    RoadmapEdge,
    RoadmapNode,
    RoadmapStage,
)
from app.main import app
from app.models.ai import AiRun
from app.services.roadmap import RoadmapService, build_template_roadmap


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
