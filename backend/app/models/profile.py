"""Student profile and transcript models (SPEC-003)."""

import uuid
from datetime import UTC, datetime

from sqlalchemy import DateTime, ForeignKey, SmallInteger, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import ARRAY, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.catalog import Course


class StudentProfile(Base):
    """Student onboarding profile and data processing consent."""

    __tablename__ = "student_profiles"

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    display_name: Mapped[str | None] = mapped_column(String(80), nullable=True)
    semester: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    interests: Mapped[list[str]] = mapped_column(ARRAY(String), nullable=False, default=list)
    current_skills: Mapped[list[str]] = mapped_column(ARRAY(String), nullable=False, default=list)
    work_style: Mapped[str | None] = mapped_column(Text, nullable=True)
    hours_per_week: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    internship_target: Mapped[str] = mapped_column(Text, nullable=False)
    budget_pref: Mapped[str] = mapped_column(String(20), nullable=False)
    consent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
        nullable=False,
    )


class TranscriptEntry(Base):
    """Student course grade entry (manual or imported from CSV)."""

    __tablename__ = "transcript_entries"
    __table_args__ = (
        UniqueConstraint("user_id", "course_id", name="uq_transcript_user_course"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    course_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("courses.id", ondelete="CASCADE"), nullable=False
    )
    grade_letter: Mapped[str] = mapped_column(String(5), nullable=False)
    semester_taken: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    source: Mapped[str] = mapped_column(String(20), nullable=False, default="manual")

    course: Mapped[Course] = relationship("Course")
