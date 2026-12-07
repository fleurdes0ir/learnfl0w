"""add student_profiles and transcript_entries tables

Revision ID: 0006
Revises: 0005
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import ARRAY, UUID

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "student_profiles",
        sa.Column("user_id", UUID(as_uuid=True), primary_key=True),
        sa.Column("display_name", sa.String(80), nullable=True),
        sa.Column("semester", sa.SmallInteger(), nullable=False),
        sa.Column("interests", ARRAY(sa.String()), nullable=False, server_default="{}"),
        sa.Column("current_skills", ARRAY(sa.String()), nullable=False, server_default="{}"),
        sa.Column("work_style", sa.Text(), nullable=True),
        sa.Column("hours_per_week", sa.SmallInteger(), nullable=False),
        sa.Column("internship_target", sa.Text(), nullable=False),
        sa.Column("budget_pref", sa.String(20), nullable=False),
        sa.Column("consent_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.CheckConstraint("semester BETWEEN 1 AND 8", name="student_profiles_semester_check"),
        sa.CheckConstraint(
            "hours_per_week BETWEEN 1 AND 80", name="student_profiles_hours_check"
        ),
        sa.CheckConstraint(
            "budget_pref IN ('free', 'paid_ok')", name="student_profiles_budget_check"
        ),
    )

    op.create_table(
        "transcript_entries",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", UUID(as_uuid=True), nullable=False),
        sa.Column("course_id", UUID(as_uuid=True), nullable=False),
        sa.Column("grade_letter", sa.String(5), nullable=False),
        sa.Column("semester_taken", sa.SmallInteger(), nullable=True),
        sa.Column("source", sa.String(20), nullable=False, server_default="manual"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["course_id"], ["courses.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("user_id", "course_id", name="uq_transcript_user_course"),
        sa.CheckConstraint(
            "grade_letter IN ('A', 'AB', 'B', 'BC', 'C', 'D', 'E')",
            name="transcript_entries_grade_check",
        ),
        sa.CheckConstraint(
            "semester_taken IS NULL OR (semester_taken BETWEEN 1 AND 8)",
            name="transcript_entries_semester_check",
        ),
        sa.CheckConstraint(
            "source IN ('manual', 'csv')",
            name="transcript_entries_source_check",
        ),
    )
    op.create_index("ix_transcript_entries_user_id", "transcript_entries", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_transcript_entries_user_id", table_name="transcript_entries")
    op.drop_table("transcript_entries")
    op.drop_table("student_profiles")
