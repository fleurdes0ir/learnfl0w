"""Events, feedback, link reports, and admin analytics endpoints (SPEC-008/009)."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import CurrentUser, RequireAdmin
from app.db.session import get_session
from app.modules.analytics.schemas import (
    EventInput,
    FeedbackInput,
    FeedbackResponse,
    LinkReportInput,
    LinkReportResponse,
    OpsReport,
    TrendReport,
)
from app.modules.analytics.service import AnalyticsService, trends_to_csv

router = APIRouter(tags=["Analytics & Feedback"])


@router.post("/events", status_code=status.HTTP_202_ACCEPTED)
async def create_event(
    body: EventInput,
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> None:
    """Record a pseudonymized analytics event."""
    await AnalyticsService(session).record_event(user.id, body)


@router.post("/feedback", status_code=status.HTTP_201_CREATED, response_model=FeedbackResponse)
async def create_feedback(
    body: FeedbackInput,
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> FeedbackResponse:
    """Submit a rating and optional comment for a session or roadmap."""
    fb = await AnalyticsService(session).create_feedback(user.id, body)
    return FeedbackResponse(
        id=fb.id,
        target_type="session" if fb.target_type == "session" else "roadmap",
        target_id=fb.target_id,
        rating=fb.rating,
        comment=fb.comment,
        created_at=fb.created_at,
    )


@router.post("/link-reports", status_code=status.HTTP_201_CREATED)
async def create_link_report(
    body: LinkReportInput,
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> dict[str, str]:
    """Report a broken catalog link."""
    try:
        report = await AnalyticsService(session).create_link_report(user.id, body)
    except ValueError as e:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(e)) from None
    return {"id": str(report.id), "status": report.status}


@router.get("/admin/link-reports", response_model=list[LinkReportResponse])
async def admin_list_link_reports(
    _admin: RequireAdmin,
    session: Annotated[AsyncSession, Depends(get_session)],
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> list[LinkReportResponse]:
    """Admin: list broken link reports."""
    return await AnalyticsService(session).list_link_reports(page=page, page_size=page_size)


@router.get("/admin/analytics/trends", response_model=TrendReport)
async def admin_trends(
    _admin: RequireAdmin,
    session: Annotated[AsyncSession, Depends(get_session)],
    date_from: Annotated[date | None, Query(alias="from")] = None,
    date_to: Annotated[date | None, Query(alias="to")] = None,
    semester: Annotated[int | None, Query(ge=1, le=8)] = None,
    career_path: Annotated[str | None, Query()] = None,
    export: Annotated[str | None, Query()] = None,
) -> TrendReport | Response:
    """Admin: k-anonymous career trends (or CSV export when export=csv)."""
    report = await AnalyticsService(session).get_trends(
        date_from=date_from,
        date_to=date_to,
        semester=semester,
        career_path=career_path,
    )
    if export == "csv":
        return Response(
            content=trends_to_csv(report),
            media_type="text/csv",
            headers={"Content-Disposition": 'attachment; filename="trends.csv"'},
        )
    return report


@router.get("/admin/analytics/ops", response_model=OpsReport)
async def admin_ops(
    _admin: RequireAdmin,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> OpsReport:
    """Admin: operational LLM, latency, cost, and link health metrics."""
    return await AnalyticsService(session).get_ops()
