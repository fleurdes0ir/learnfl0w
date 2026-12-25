"""Pydantic schemas for student profile, courses, and transcript (SPEC-003)."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

Grade = Literal["A", "AB", "B", "BC", "C", "D", "E"]
BudgetPref = Literal["free", "paid_ok"]
ShortTag = Annotated[str, Field(min_length=1, max_length=60)]


class ProfileInput(BaseModel):
    """Create or update student profile."""

    display_name: str | None = Field(default=None, max_length=80)
    semester: int = Field(..., ge=1, le=8)
    interests: list[ShortTag] = Field(default_factory=list, max_length=20)
    current_skills: list[ShortTag] = Field(default_factory=list, max_length=30)
    hours_per_week: int = Field(..., ge=1, le=80)
    internship_target: str = Field(..., min_length=1)
    budget_pref: BudgetPref
    consent: bool

    @field_validator("consent")
    @classmethod
    def require_consent(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Consent must be true to save profile")
        return value


class ProfileResponse(BaseModel):
    """Student profile response."""

    model_config = ConfigDict(from_attributes=True)

    display_name: str | None = None
    semester: int
    interests: list[str]
    current_skills: list[str]
    hours_per_week: int
    internship_target: str
    budget_pref: BudgetPref
    consent: bool = True
    work_style: str | None = None
    consent_at: datetime


class CourseResponse(BaseModel):
    """Catalog course response."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    name: str
    semester: int
    description: str
    is_mappable: bool


class TranscriptEntryInput(BaseModel):
    """Single transcript entry input."""

    course_id: UUID
    grade_letter: Grade
    semester_taken: int | None = Field(default=None, ge=1, le=8)


class TranscriptEntryResponse(TranscriptEntryInput):
    """Transcript entry returned to client."""

    id: UUID
    course_name: str
    source: Literal["manual", "csv"]


class InvalidCsvRow(BaseModel):
    """Invalid row reported during CSV import preview/save."""

    line: int
    raw: str
    reason: str
    suggestions: list[str] = Field(default_factory=list)


class TranscriptImportResult(BaseModel):
    """Result of CSV transcript import."""

    dry_run: bool
    valid: list[TranscriptEntryInput]
    invalid: list[InvalidCsvRow]
    saved_count: int
