"""SQLAlchemy models. Import all models here for Alembic discovery."""

from app.models.ai import AiRun
from app.models.conversation import Conversation, Message
from app.modules.accounts.models import RefreshToken, User
from app.modules.analytics.models import AnalyticsEvent, Feedback, LinkReport
from app.modules.catalog.models import (
    CareerPath,
    Certification,
    Course,
    CourseCareerpathMap,
    LearningMaterial,
)
from app.modules.profile.models import StudentProfile, TranscriptEntry
from app.modules.roadmaps.models import Roadmap, RoadmapProgress

__all__ = [
    "User",
    "RefreshToken",
    "AiRun",
    "Course",
    "CareerPath",
    "CourseCareerpathMap",
    "Certification",
    "LearningMaterial",
    "Conversation",
    "Message",
    "StudentProfile",
    "TranscriptEntry",
    "Roadmap",
    "RoadmapProgress",
    "Feedback",
    "LinkReport",
    "AnalyticsEvent",
]
