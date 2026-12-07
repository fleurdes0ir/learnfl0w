"""API request and response schemas for roadmaps (SPEC-006)."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.ai.schemas.roadmap import RoadmapContent


class RoadmapGenerateRequest(BaseModel):
    career_path_code: str = Field(..., pattern=r"^CP-[0-9]{2}$")
    conversation_id: UUID | None = None


class RoadmapSummary(BaseModel):
    id: UUID
    career_path_code: str
    version: int
    source: Literal["ai", "template"]
    created_at: datetime


class RoadmapDetail(BaseModel):
    id: UUID
    version: int
    source: Literal["ai", "template"]
    content: RoadmapContent
    completed_node_ids: list[str]
    created_at: datetime


class RoadmapPage(BaseModel):
    items: list[RoadmapSummary]
    page: int
    page_size: int
    total: int


class RoadmapProgressInput(BaseModel):
    node_id: str = Field(..., pattern=r"^N[0-9]+$")
    completed: bool
