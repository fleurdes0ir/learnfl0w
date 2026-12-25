"""Tests for model auto-discovery and v1 router registry (T3.1)."""

from app.api.v1.router import ROUTER_MODULES, api_v1
from app.db.base import Base
from app.db.registry import load_all_models

EXPECTED_TABLES = {
    "ai_runs",
    "analytics_events",
    "auth_refresh_tokens",
    "career_paths",
    "certifications",
    "conversations",
    "course_career_map",
    "courses",
    "feedback",
    "learning_materials",
    "link_reports",
    "messages",
    "roadmap_progress",
    "roadmaps",
    "student_profiles",
    "transcript_entries",
    "users",
}


def test_load_all_models_registers_all_tables() -> None:
    loaded = load_all_models()
    assert loaded
    assert EXPECTED_TABLES.issubset(set(Base.metadata.tables.keys()))


def test_router_modules_sorted_and_registered() -> None:
    assert list(ROUTER_MODULES) == sorted(ROUTER_MODULES)
    assert len(api_v1.routes) > 0
