"""Roadmap generation, validation retry, template fallback, and progress (SPEC-006)."""

from __future__ import annotations

import json
import uuid
from typing import TYPE_CHECKING, cast

from pydantic import ValidationError
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.ai.guardrails.roadmap import validate_roadmap
from app.ai.langflow.client import FlowOutputError, LangflowUnavailableError, extract_json
from app.ai.schemas.roadmap import (
    BudgetPref,
    CostType,
    RoadmapAssumptions,
    RoadmapContent,
    RoadmapEdge,
    RoadmapNode,
    RoadmapStage,
)
from app.core.config import get_settings
from app.modules.catalog.models import (
    CareerPath,
    Certification,
    Course,
    CourseCareerpathMap,
    LearningMaterial,
)
from app.modules.profile.models import StudentProfile, TranscriptEntry
from app.modules.roadmaps.models import Roadmap, RoadmapProgress
from app.modules.roadmaps.schemas import RoadmapDetail, RoadmapPage, RoadmapSummary
from app.services.ai import AiService

if TYPE_CHECKING:
    from app.ai.langflow.client import LangflowClient


def build_template_roadmap(
    career_path: CareerPath,
    courses: list[Course],
    materials: list[LearningMaterial],
    certifications: list[Certification],
    completed_courses: dict[str, str],
    hours_per_week: int,
    internship_target: str,
    budget_pref: BudgetPref,
) -> RoadmapContent:
    """Build a deterministic connected DAG roadmap from active catalog candidates."""
    if not (courses or materials or certifications):
        raise ValueError("No active catalog candidates available for this career path")

    sorted_courses = sorted(courses, key=lambda c: c.semester)
    sorted_certs = sorted(
        certifications,
        key=lambda c: (
            (0 if c.cost_type in ("free", "freemium") else 1) if budget_pref == "free" else 0
        ),
    )

    buckets: list[tuple[str, list[RoadmapNode]]] = []
    node_idx = 1

    def next_node_id() -> str:
        nonlocal node_idx
        nid = f"N{node_idx}"
        node_idx += 1
        return nid

    def make_course_node(course: Course, stage_id: str) -> RoadmapNode:
        grade = completed_courses.get(course.code)
        return RoadmapNode(
            id=next_node_id(),
            type="course",
            stage_id=stage_id,
            ref_id=course.code,
            label=course.name[:160],
            reason="Mata kuliah terkurasi yang relevan dengan jalur ini",
            status="completed" if grade is not None else "not_taken",
            grade=grade,
        )

    def make_material_node(mat: LearningMaterial, stage_id: str) -> RoadmapNode:
        return RoadmapNode(
            id=next_node_id(),
            type="material",
            stage_id=stage_id,
            ref_id=mat.code,
            label=mat.title[:160],
            reason="Materi pendamping terkurasi dari katalog",
            cost_type=cast(CostType, mat.cost_type),
        )

    s1_nodes = [make_course_node(c, "S1") for c in sorted_courses[:3]] + [
        make_material_node(m, "S1") for m in materials[:2]
    ]
    if s1_nodes:
        buckets.append(("Fondasi", s1_nodes))

    s2_nodes = [make_course_node(c, "S2") for c in sorted_courses[3:6]] + [
        make_material_node(m, "S2") for m in materials[2:4]
    ]
    if s2_nodes:
        buckets.append(("Penguatan Inti", s2_nodes))

    s3_nodes: list[RoadmapNode] = []
    for cert in sorted_certs[:2]:
        reason = "Sertifikasi terkurasi untuk validasi kompetensi"
        if budget_pref == "free" and cert.cost_type == "paid":
            reason = "Sertifikasi opsional (berbayar) untuk validasi lanjutan"
        s3_nodes.append(
            RoadmapNode(
                id=next_node_id(),
                type="certification",
                stage_id="S3",
                ref_id=cert.code,
                label=cert.name[:160],
                reason=reason,
                cost_type=cast(CostType, cert.cost_type),
            )
        )
    if s3_nodes:
        buckets.append(("Persiapan Karir", s3_nodes))

    stages: list[RoadmapStage] = []
    all_nodes: list[RoadmapNode] = []
    for order, (title, stage_nodes) in enumerate(buckets, start=1):
        sid = f"S{order}"
        for node in stage_nodes:
            node.stage_id = sid
            all_nodes.append(node)
        weeks = max(2, min(52, round(len(stage_nodes) * max(1, 20 // max(1, hours_per_week)))))
        stages.append(RoadmapStage(id=sid, title=title, order=order, estimated_weeks=weeks))

    edges = [
        RoadmapEdge(
            from_node=all_nodes[i].id,
            to=all_nodes[i + 1].id,
            relation="recommended_next",
        )
        for i in range(len(all_nodes) - 1)
    ]

    return RoadmapContent(
        schema_version="1.0",
        career_path_code=career_path.code,
        summary=f"Versi dasar (templat terkurasi) untuk jalur {career_path.name}."[:600],
        assumptions=RoadmapAssumptions(
            hours_per_week=hours_per_week,
            internship_target=internship_target,
            budget=budget_pref,
        ),
        stages=stages,
        nodes=all_nodes,
        edges=edges,
        general_tips=[
            "Fokus pada mata kuliah yang belum ditempuh terlebih dahulu.",
            "Catat progres setiap tahap secara berkala.",
        ],
    )


class RoadmapService:
    """Generate, validate, store, and track roadmaps."""

    def __init__(self, db: AsyncSession, langflow: LangflowClient | None = None) -> None:
        self._db = db
        self._langflow = langflow

    async def _load_candidates(
        self, career_path_id: uuid.UUID
    ) -> tuple[list[Course], list[LearningMaterial], list[Certification]]:
        course_stmt = (
            select(Course)
            .join(CourseCareerpathMap, CourseCareerpathMap.course_id == Course.id)
            .where(
                CourseCareerpathMap.career_path_id == career_path_id,
                Course.is_mappable.is_(True),
            )
            .order_by(CourseCareerpathMap.relevance.desc(), Course.semester)
        )
        courses = list((await self._db.execute(course_stmt)).scalars().all())
        if not courses:
            fallback_courses = await self._db.execute(
                select(Course)
                .where(Course.is_mappable.is_(True))
                .order_by(Course.semester)
                .limit(6)
            )
            courses = list(fallback_courses.scalars().all())

        mat_stmt = (
            select(LearningMaterial)
            .where(
                LearningMaterial.status == "active",
                LearningMaterial.career_path_ids.contains([career_path_id]),
            )
            .limit(6)
        )
        materials = list((await self._db.execute(mat_stmt)).scalars().all())
        if not materials:
            fallback_mats = await self._db.execute(
                select(LearningMaterial).where(LearningMaterial.status == "active").limit(4)
            )
            materials = list(fallback_mats.scalars().all())

        cert_stmt = (
            select(Certification)
            .where(
                Certification.status == "active",
                Certification.career_path_ids.contains([career_path_id]),
            )
            .limit(4)
        )
        certs = list((await self._db.execute(cert_stmt)).scalars().all())
        if not certs:
            fallback_certs = await self._db.execute(
                select(Certification).where(Certification.status == "active").limit(2)
            )
            certs = list(fallback_certs.scalars().all())

        return courses, materials, certs

    async def generate_roadmap(
        self,
        user_id: uuid.UUID,
        career_path_code: str,
        conversation_id: uuid.UUID | None = None,
    ) -> Roadmap:
        cp_res = await self._db.execute(
            select(CareerPath).where(
                CareerPath.code == career_path_code, CareerPath.is_active.is_(True)
            )
        )
        career_path = cp_res.scalar_one_or_none()
        if not career_path:
            raise ValueError(f"Career path '{career_path_code}' not found")

        profile_res = await self._db.execute(
            select(StudentProfile).where(StudentProfile.user_id == user_id)
        )
        profile = profile_res.scalar_one_or_none()
        hours_per_week = profile.hours_per_week if profile else 10
        internship_target = profile.internship_target if profile else "Semester 6"
        budget_pref: BudgetPref = (
            cast(BudgetPref, profile.budget_pref)
            if profile and profile.budget_pref in ("free", "paid_ok")
            else "free"
        )

        transcript_res = await self._db.execute(
            select(TranscriptEntry)
            .options(selectinload(TranscriptEntry.course))
            .where(TranscriptEntry.user_id == user_id)
        )
        completed_courses = {
            entry.course.code: entry.grade_letter for entry in transcript_res.scalars().all()
        }

        courses, materials, certs = await self._load_candidates(career_path.id)
        allowed_refs = {
            "course": {c.code for c in courses},
            "material": {m.code for m in materials},
            "certification": {c.code for c in certs},
        }

        content: RoadmapContent | None = None
        source = "template"

        if self._langflow is not None:
            feedback_errors: list[str] = []
            for _attempt in range(2):
                payload = {
                    "career_path_code": career_path.code,
                    "assumptions": {
                        "hours_per_week": hours_per_week,
                        "internship_target": internship_target,
                        "budget": budget_pref,
                    },
                    "completed_courses": completed_courses,
                    "candidates": {
                        "courses": [c.code for c in courses],
                        "materials": [m.code for m in materials],
                        "certifications": [c.code for c in certs],
                    },
                    "feedback_errors": feedback_errors,
                }
                try:
                    run_res = await AiService(self._langflow, self._db).run_flow(
                        "roadmap-builder",
                        json.dumps(payload),
                        session_id=str(conversation_id or user_id),
                        conversation_id=str(conversation_id) if conversation_id else None,
                        timeout=get_settings().langflow_roadmap_timeout_seconds,
                    )
                    candidate = RoadmapContent.model_validate(extract_json(run_res.payload))
                    errors = validate_roadmap(
                        candidate, allowed_refs, completed_courses, budget_pref
                    )
                    if not errors:
                        content = candidate
                        source = "ai"
                        break
                    feedback_errors = errors
                except (
                    LangflowUnavailableError,
                    FlowOutputError,
                    ValidationError,
                    ValueError,
                ) as e:
                    feedback_errors = [str(e)]

        if content is None:
            content = build_template_roadmap(
                career_path=career_path,
                courses=courses,
                materials=materials,
                certifications=certs,
                completed_courses=completed_courses,
                hours_per_week=hours_per_week,
                internship_target=internship_target,
                budget_pref=budget_pref,
            )
            source = "template"

        ver_stmt = select(func.max(Roadmap.version)).where(
            Roadmap.user_id == user_id, Roadmap.career_path_id == career_path.id
        )
        max_ver = (await self._db.execute(ver_stmt)).scalar() or 0

        roadmap = Roadmap(
            user_id=user_id,
            conversation_id=conversation_id,
            career_path_id=career_path.id,
            version=max_ver + 1,
            content=content.model_dump(by_alias=True),
            source=source,
        )
        self._db.add(roadmap)
        await self._db.commit()
        await self._db.refresh(roadmap)
        return roadmap

    async def list_roadmaps(
        self, user_id: uuid.UUID, page: int = 1, page_size: int = 20
    ) -> RoadmapPage:
        base_stmt = (
            select(Roadmap)
            .options(selectinload(Roadmap.career_path))
            .where(Roadmap.user_id == user_id)
            .order_by(Roadmap.created_at.desc())
        )
        count_stmt = select(func.count()).select_from(
            select(Roadmap.id).where(Roadmap.user_id == user_id).subquery()
        )
        total = (await self._db.execute(count_stmt)).scalar() or 0
        rows = (
            (await self._db.execute(base_stmt.offset((page - 1) * page_size).limit(page_size)))
            .scalars()
            .all()
        )
        return RoadmapPage(
            items=[
                RoadmapSummary(
                    id=r.id,
                    career_path_code=r.career_path.code,
                    version=r.version,
                    source="ai" if r.source == "ai" else "template",
                    created_at=r.created_at,
                )
                for r in rows
            ],
            page=page,
            page_size=page_size,
            total=total,
        )

    async def get_roadmap(self, user_id: uuid.UUID, roadmap_id: uuid.UUID) -> RoadmapDetail | None:
        stmt = (
            select(Roadmap)
            .options(selectinload(Roadmap.progress))
            .where(Roadmap.id == roadmap_id, Roadmap.user_id == user_id)
        )
        roadmap = (await self._db.execute(stmt)).scalar_one_or_none()
        if not roadmap:
            return None
        return RoadmapDetail(
            id=roadmap.id,
            version=roadmap.version,
            source="ai" if roadmap.source == "ai" else "template",
            content=RoadmapContent.model_validate(roadmap.content),
            completed_node_ids=[p.node_id for p in roadmap.progress],
            created_at=roadmap.created_at,
        )

    async def set_node_progress(
        self,
        user_id: uuid.UUID,
        roadmap_id: uuid.UUID,
        node_id: str,
        completed: bool,
    ) -> bool:
        stmt = select(Roadmap).where(Roadmap.id == roadmap_id, Roadmap.user_id == user_id)
        roadmap = (await self._db.execute(stmt)).scalar_one_or_none()
        if not roadmap:
            return False

        raw_nodes = roadmap.content.get("nodes")
        if not isinstance(raw_nodes, list) or not any(
            isinstance(n, dict) and n.get("id") == node_id for n in raw_nodes
        ):
            return False

        if completed:
            existing = (
                await self._db.execute(
                    select(RoadmapProgress).where(
                        RoadmapProgress.roadmap_id == roadmap_id,
                        RoadmapProgress.node_id == node_id,
                    )
                )
            ).scalar_one_or_none()
            if not existing:
                self._db.add(RoadmapProgress(roadmap_id=roadmap_id, node_id=node_id))
        else:
            await self._db.execute(
                delete(RoadmapProgress).where(
                    RoadmapProgress.roadmap_id == roadmap_id,
                    RoadmapProgress.node_id == node_id,
                )
            )
        await self._db.commit()
        return True

    async def delete_roadmap(self, user_id: uuid.UUID, roadmap_id: uuid.UUID) -> bool:
        stmt = select(Roadmap).where(Roadmap.id == roadmap_id, Roadmap.user_id == user_id)
        roadmap = (await self._db.execute(stmt)).scalar_one_or_none()
        if not roadmap:
            return False
        await self._db.delete(roadmap)
        await self._db.commit()
        return True
