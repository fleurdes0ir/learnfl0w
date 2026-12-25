"""Analytics, feedback, link reports, and admin metrics service (SPEC-008/009)."""

import csv
import hashlib
import hmac
import io
import math
import uuid
from collections import Counter, defaultdict
from collections.abc import Callable
from datetime import UTC, date, datetime, time

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.models import AiRun
from app.core.config import get_settings
from app.modules.accounts.models import User
from app.modules.analytics.models import AnalyticsEvent, Feedback, LinkReport
from app.modules.analytics.schemas import (
    EventInput,
    FeedbackInput,
    FunnelMetrics,
    LatencyMetrics,
    LinkHealthMetrics,
    LinkReportInput,
    LinkReportResponse,
    LlmMetrics,
    OpsReport,
    SatisfactionMetrics,
    SemesterDistributionItem,
    TopCareerPathItem,
    TopClickedReferenceItem,
    TopCourseItem,
    TrendReport,
    UsageMetrics,
    WeeklyTrendItem,
)
from app.modules.catalog.models import CareerPath, Certification, LearningMaterial
from app.modules.profile.models import StudentProfile
from app.modules.roadmaps.models import Roadmap

_SENSITIVE_KEYS: frozenset[str] = frozenset(
    {"content", "message", "text", "email", "password", "token", "secret"}
)
K_ANONYMITY_THRESHOLD = 5


def pseudonymize_user_id(user_id: uuid.UUID, secret: str) -> str:
    """Return deterministic HMAC-SHA256 hex pseudonym for analytics storage."""
    return hmac.new(
        secret.encode("utf-8"), str(user_id).encode("utf-8"), hashlib.sha256
    ).hexdigest()


def sanitize_event_payload(payload: dict[str, object]) -> dict[str, object]:
    """Drop keys that could hold message text or personal identifiers."""
    return {k: v for k, v in payload.items() if k.lower() not in _SENSITIVE_KEYS}


def filter_k_anonymous[T](
    rows: list[T],
    count_getter: Callable[[T], int],
    k: int = K_ANONYMITY_THRESHOLD,
) -> list[T]:
    """Hide segments with fewer than k distinct users."""
    return [row for row in rows if count_getter(row) >= k]


def compute_p95(values: list[int]) -> int:
    """Compute 95th percentile latency in milliseconds."""
    if not values:
        return 0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, math.ceil(0.95 * len(ordered)) - 1))
    return ordered[idx]


def trends_to_csv(report: TrendReport) -> str:
    """Export aggregate trends as CSV without individual user records."""
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["section", "key", "subkey", "value"])
    for cp in report.top_career_paths:
        writer.writerow(["top_career_paths", cp.career_path_code, "", cp.sessions])
    for wt in report.weekly_trend:
        writer.writerow(["weekly_trend", wt.week.isoformat(), wt.career_path_code, wt.sessions])
    for sem in report.semester_distribution:
        writer.writerow(["semester_distribution", f"semester_{sem.semester}", "", sem.users])
    for course in report.top_courses_in_roadmaps:
        writer.writerow(["top_courses_in_roadmaps", course.course_code, "", course.count])
    for ref in report.top_clicked_references:
        writer.writerow(["top_clicked_references", ref.entity_type, ref.code, ref.clicks])
    writer.writerow(["satisfaction", "average_rating", "", report.satisfaction.average_rating])
    writer.writerow(["satisfaction", "count", "", report.satisfaction.count])
    return buf.getvalue()


class AnalyticsService:
    """Service for user events, feedback, link reports, and admin analytics."""

    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def record_event(self, user_id: uuid.UUID, data: EventInput) -> None:
        pseudo = pseudonymize_user_id(user_id, get_settings().jwt_secret)
        event = AnalyticsEvent(
            pseudo_user_id=pseudo,
            event_type=data.event_type,
            payload=sanitize_event_payload(data.payload),
        )
        self._db.add(event)
        await self._db.commit()

    async def create_feedback(self, user_id: uuid.UUID, data: FeedbackInput) -> Feedback:
        fb = Feedback(
            user_id=user_id,
            target_type=data.target_type,
            target_id=data.target_id,
            rating=data.rating,
            comment=data.comment,
        )
        self._db.add(fb)
        await self._db.commit()
        await self._db.refresh(fb)
        return fb

    async def create_link_report(self, user_id: uuid.UUID, data: LinkReportInput) -> LinkReport:
        if data.entity_type == "certification":
            res = await self._db.execute(
                select(Certification.id).where(Certification.id == data.entity_id)
            )
        else:
            res = await self._db.execute(
                select(LearningMaterial.id).where(LearningMaterial.id == data.entity_id)
            )
        if res.scalar_one_or_none() is None:
            raise ValueError("Catalog item not found")

        report = LinkReport(
            user_id=user_id,
            entity_type=data.entity_type,
            entity_id=data.entity_id,
            status="open",
        )
        self._db.add(report)
        await self._db.commit()
        await self._db.refresh(report)
        return report

    async def list_link_reports(
        self, page: int = 1, page_size: int = 20
    ) -> list[LinkReportResponse]:
        stmt = (
            select(LinkReport)
            .order_by(LinkReport.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        reports = list((await self._db.execute(stmt)).scalars().all())
        if not reports:
            return []

        cert_ids = [r.entity_id for r in reports if r.entity_type == "certification"]
        mat_ids = [r.entity_id for r in reports if r.entity_type == "material"]

        names: dict[uuid.UUID, str] = {}
        if cert_ids:
            cert_rows = (
                await self._db.execute(
                    select(Certification.id, Certification.name).where(
                        Certification.id.in_(cert_ids)
                    )
                )
            ).all()
            names.update({cid: cname for cid, cname in cert_rows})
        if mat_ids:
            mat_rows = (
                await self._db.execute(
                    select(LearningMaterial.id, LearningMaterial.title).where(
                        LearningMaterial.id.in_(mat_ids)
                    )
                )
            ).all()
            names.update({mid: mtitle for mid, mtitle in mat_rows})

        return [
            LinkReportResponse(
                id=r.id,
                entity_type=r.entity_type,
                entity_id=r.entity_id,
                entity_name=names.get(r.entity_id, str(r.entity_id)),
                status="resolved" if r.status == "resolved" else "open",
                created_at=r.created_at,
            )
            for r in reports
        ]

    async def get_trends(
        self,
        date_from: date | None = None,
        date_to: date | None = None,
        semester: int | None = None,
        career_path: str | None = None,
    ) -> TrendReport:
        start_dt = datetime.combine(date_from, time.min, tzinfo=UTC) if date_from else None
        end_dt = datetime.combine(date_to, time.max, tzinfo=UTC) if date_to else None

        rm_stmt = (
            select(Roadmap.user_id, CareerPath.code, Roadmap.created_at, Roadmap.content)
            .join(CareerPath, CareerPath.id == Roadmap.career_path_id)
            .outerjoin(StudentProfile, StudentProfile.user_id == Roadmap.user_id)
        )
        if start_dt:
            rm_stmt = rm_stmt.where(Roadmap.created_at >= start_dt)
        if end_dt:
            rm_stmt = rm_stmt.where(Roadmap.created_at <= end_dt)
        if semester is not None:
            rm_stmt = rm_stmt.where(StudentProfile.semester == semester)
        if career_path:
            rm_stmt = rm_stmt.where(CareerPath.code == career_path)

        rm_rows = (await self._db.execute(rm_stmt)).all()

        cp_counts: Counter[str] = Counter()
        cp_users: dict[str, set[uuid.UUID]] = defaultdict(set)
        week_counts: Counter[tuple[date, str]] = Counter()
        week_users: dict[tuple[date, str], set[uuid.UUID]] = defaultdict(set)
        course_counts: Counter[str] = Counter()
        course_users: dict[str, set[uuid.UUID]] = defaultdict(set)

        for uid, cp_code, created_at, content in rm_rows:
            cp_counts[cp_code] += 1
            cp_users[cp_code].add(uid)

            wk = (created_at.date()).fromordinal(
                created_at.date().toordinal() - created_at.date().weekday()
            )
            week_counts[(wk, cp_code)] += 1
            week_users[(wk, cp_code)].add(uid)

            nodes = content.get("nodes") if isinstance(content, dict) else None
            if isinstance(nodes, list):
                for node in nodes:
                    if isinstance(node, dict) and node.get("type") == "course":
                        ref_id = node.get("ref_id")
                        if isinstance(ref_id, str):
                            course_counts[ref_id] += 1
                            course_users[ref_id].add(uid)

        top_paths = [
            TopCareerPathItem(career_path_code=code, sessions=cnt)
            for code, cnt in cp_counts.most_common(10)
            if len(cp_users[code]) >= K_ANONYMITY_THRESHOLD
        ]
        weekly = [
            WeeklyTrendItem(week=wk, career_path_code=code, sessions=cnt)
            for (wk, code), cnt in sorted(week_counts.items())
            if len(week_users[(wk, code)]) >= K_ANONYMITY_THRESHOLD
        ]
        top_courses = [
            TopCourseItem(course_code=code, count=cnt)
            for code, cnt in course_counts.most_common(10)
            if len(course_users[code]) >= K_ANONYMITY_THRESHOLD
        ]

        sem_stmt = select(StudentProfile.semester, func.count(StudentProfile.user_id)).group_by(
            StudentProfile.semester
        )
        if semester is not None:
            sem_stmt = sem_stmt.where(StudentProfile.semester == semester)
        sem_rows = (await self._db.execute(sem_stmt)).all()
        sem_dist = filter_k_anonymous(
            [SemesterDistributionItem(semester=s, users=u) for s, u in sorted(sem_rows)],
            lambda r: r.users,
        )

        ev_stmt = select(
            AnalyticsEvent.event_type, AnalyticsEvent.pseudo_user_id, AnalyticsEvent.payload
        )
        if start_dt:
            ev_stmt = ev_stmt.where(AnalyticsEvent.created_at >= start_dt)
        if end_dt:
            ev_stmt = ev_stmt.where(AnalyticsEvent.created_at <= end_dt)
        ev_rows = (await self._db.execute(ev_stmt)).all()

        event_users: dict[str, set[str]] = defaultdict(set)
        click_counts: Counter[tuple[str, str]] = Counter()
        click_users: dict[tuple[str, str], set[str]] = defaultdict(set)
        for ev_type, pseudo_uid, payload in ev_rows:
            event_users[ev_type].add(pseudo_uid)
            if ev_type == "reference_click" and isinstance(payload, dict):
                etype = str(payload.get("entity_type") or "")
                ecode = str(payload.get("code") or "")
                if etype and ecode:
                    click_counts[(etype, ecode)] += 1
                    click_users[(etype, ecode)].add(pseudo_uid)

        top_clicks = [
            TopClickedReferenceItem(entity_type=et, code=ec, clicks=cnt)
            for (et, ec), cnt in click_counts.most_common(10)
            if len(click_users[(et, ec)]) >= K_ANONYMITY_THRESHOLD
        ]

        user_total = (await self._db.execute(select(func.count(User.id)))).scalar() or 0

        def k_count(val: int) -> int:
            return val if val >= K_ANONYMITY_THRESHOLD else 0

        funnel = FunnelMetrics(
            login=k_count(user_total),
            session_started=k_count(len(event_users["session_start"])),
            session_completed=k_count(len(event_users["session_complete"])),
            roadmap_viewed=k_count(len(event_users["roadmap_view"])),
            reference_clicked=k_count(len(event_users["reference_click"])),
        )

        fb_stmt = select(func.avg(Feedback.rating), func.count(Feedback.id))
        if start_dt:
            fb_stmt = fb_stmt.where(Feedback.created_at >= start_dt)
        if end_dt:
            fb_stmt = fb_stmt.where(Feedback.created_at <= end_dt)
        avg_rating, fb_count = (await self._db.execute(fb_stmt)).one()
        fb_total = int(fb_count or 0)
        satisfaction = (
            SatisfactionMetrics(average_rating=round(float(avg_rating or 0.0), 2), count=fb_total)
            if fb_total >= K_ANONYMITY_THRESHOLD
            else SatisfactionMetrics()
        )

        return TrendReport(
            top_career_paths=top_paths,
            weekly_trend=weekly,
            semester_distribution=sem_dist,
            top_courses_in_roadmaps=top_courses,
            top_clicked_references=top_clicks,
            funnel=funnel,
            satisfaction=satisfaction,
        )

    async def get_ops(self) -> OpsReport:
        runs = list((await self._db.execute(select(AiRun))).scalars().all())
        chat_latencies = [
            r.latency_ms for r in runs if r.flow_name in ("slot-extractor", "consultant-reply")
        ]
        roadmap_latencies = [r.latency_ms for r in runs if r.flow_name == "roadmap-builder"]
        total_runs = len(runs)
        errors = sum(1 for r in runs if r.status != "success")
        fallbacks = sum(1 for r in runs if r.fallback_used)
        tokens_in = sum(r.tokens_in or 0 for r in runs)
        tokens_out = sum(r.tokens_out or 0 for r in runs)

        rm_sources = (await self._db.execute(select(Roadmap.source))).scalars().all()
        total_roadmaps = len(rm_sources)
        template_roadmaps = sum(1 for s in rm_sources if s == "template")

        cert_status = (
            await self._db.execute(
                select(Certification.status, func.count(Certification.id)).group_by(
                    Certification.status
                )
            )
        ).all()
        mat_status = (
            await self._db.execute(
                select(LearningMaterial.status, func.count(LearningMaterial.id)).group_by(
                    LearningMaterial.status
                )
            )
        ).all()
        link_counts: Counter[str] = Counter()
        for st, cnt in list(cert_status) + list(mat_status):
            link_counts[st] += int(cnt)

        # shortcut: rough Vertex Flash blend rate ($0.10/1M in, $0.40/1M out) for demo ops view
        est_cost = round((tokens_in * 0.10 + tokens_out * 0.40) / 1_000_000, 4)

        return OpsReport(
            latency_ms=LatencyMetrics(
                chat_first_token_p95=compute_p95(chat_latencies),
                chat_turn_p95=compute_p95(chat_latencies),
                roadmap_p95=compute_p95(roadmap_latencies),
            ),
            llm=LlmMetrics(
                error_rate=round(errors / total_runs, 4) if total_runs else 0.0,
                fallback_rate=round(fallbacks / total_runs, 4) if total_runs else 0.0,
                template_roadmap_rate=(
                    round(template_roadmaps / total_roadmaps, 4) if total_roadmaps else 0.0
                ),
                schema_valid_rate=(
                    round((total_runs - errors) / total_runs, 4) if total_runs else 1.0
                ),
            ),
            usage=UsageMetrics(
                tokens_in=tokens_in,
                tokens_out=tokens_out,
                estimated_cost_usd=est_cost,
            ),
            links=LinkHealthMetrics(
                active=link_counts["active"],
                needs_review=link_counts["needs_review"],
                inactive=link_counts["inactive"],
            ),
        )
