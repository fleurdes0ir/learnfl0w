"""Schemas for events, feedback, link reports, and admin analytics (SPEC-008/009)."""

from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class EventInput(BaseModel):
    event_type: Literal["reference_click", "roadmap_view", "session_start", "session_complete"]
    payload: dict[str, object] = Field(default_factory=dict)


class FeedbackInput(BaseModel):
    target_type: Literal["session", "roadmap"]
    target_id: UUID
    rating: int = Field(..., ge=1, le=5)
    comment: str | None = Field(default=None, max_length=1000)


class FeedbackResponse(BaseModel):
    id: UUID
    target_type: Literal["session", "roadmap"]
    target_id: UUID
    rating: int
    comment: str | None = None
    created_at: datetime


class LinkReportInput(BaseModel):
    entity_type: Literal["certification", "material"]
    entity_id: UUID


class LinkReportResponse(BaseModel):
    id: UUID
    entity_type: str
    entity_id: UUID
    entity_name: str
    status: Literal["open", "resolved"]
    created_at: datetime


class TopCareerPathItem(BaseModel):
    career_path_code: str
    sessions: int


class WeeklyTrendItem(BaseModel):
    week: date
    career_path_code: str
    sessions: int


class SemesterDistributionItem(BaseModel):
    semester: int
    users: int


class TopCourseItem(BaseModel):
    course_code: str
    count: int


class TopClickedReferenceItem(BaseModel):
    entity_type: str
    code: str
    clicks: int


class FunnelMetrics(BaseModel):
    login: int = 0
    session_started: int = 0
    session_completed: int = 0
    roadmap_viewed: int = 0
    reference_clicked: int = 0


class SatisfactionMetrics(BaseModel):
    average_rating: float = 0.0
    count: int = 0


class TrendReport(BaseModel):
    top_career_paths: list[TopCareerPathItem] = Field(default_factory=list)
    weekly_trend: list[WeeklyTrendItem] = Field(default_factory=list)
    semester_distribution: list[SemesterDistributionItem] = Field(default_factory=list)
    top_courses_in_roadmaps: list[TopCourseItem] = Field(default_factory=list)
    top_clicked_references: list[TopClickedReferenceItem] = Field(default_factory=list)
    funnel: FunnelMetrics = Field(default_factory=FunnelMetrics)
    satisfaction: SatisfactionMetrics = Field(default_factory=SatisfactionMetrics)


class LatencyMetrics(BaseModel):
    chat_first_token_p95: int = 0
    chat_turn_p95: int = 0
    roadmap_p95: int = 0


class LlmMetrics(BaseModel):
    error_rate: float = 0.0
    fallback_rate: float = 0.0
    template_roadmap_rate: float = 0.0
    schema_valid_rate: float = 1.0


class UsageMetrics(BaseModel):
    tokens_in: int = 0
    tokens_out: int = 0
    estimated_cost_usd: float = 0.0


class LinkHealthMetrics(BaseModel):
    active: int = 0
    needs_review: int = 0
    inactive: int = 0


class OpsReport(BaseModel):
    latency_ms: LatencyMetrics = Field(default_factory=LatencyMetrics)
    llm: LlmMetrics = Field(default_factory=LlmMetrics)
    usage: UsageMetrics = Field(default_factory=UsageMetrics)
    links: LinkHealthMetrics = Field(default_factory=LinkHealthMetrics)
