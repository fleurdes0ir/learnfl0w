"""Conversation service (SPEC-005). Business logic for chat sessions."""

from __future__ import annotations

import json
import uuid
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from typing import TYPE_CHECKING

from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.ai.dialog.state import Action, ActionKind, Intent, Stage, missing_slots, next_step
from app.ai.guardrails import check_daily_sessions, detect_prompt_injection, filter_urls
from app.ai.langflow.client import FlowOutputError, LangflowUnavailableError, extract_json
from app.core.config import get_settings
from app.models.catalog import CareerPath
from app.models.conversation import Conversation, Message
from app.models.profile import StudentProfile
from app.schemas.conversation import SlotExtractorOutput
from app.services.ai import AiService
from app.services.roadmap import RoadmapService

if TYPE_CHECKING:
    from app.ai.langflow.client import LangflowClient

_AFFIRMATIVE_REPLIES: frozenset[str] = frozenset(
    {"ya", "iya", "benar", "setuju", "ok", "oke", "lanjut", "confirm", "yes"}
)


class ConversationService:
    def __init__(
        self, db: AsyncSession, langflow: LangflowClient | None, user_id: uuid.UUID
    ) -> None:
        self._db = db
        self._langflow = langflow
        self._user_id = user_id

    async def _preload_profile_slots(self) -> dict[str, object]:
        result = await self._db.execute(
            select(StudentProfile).where(StudentProfile.user_id == self._user_id)
        )
        profile = result.scalar_one_or_none()
        if not profile:
            return {}
        slots: dict[str, object] = {}
        for key in (
            "interests",
            "current_skills",
            "work_style",
            "hours_per_week",
            "internship_target",
            "budget_pref",
        ):
            val = getattr(profile, key, None)
            if val:
                slots[key] = val
        return slots

    async def _load_valid_path_codes(self) -> list[str]:
        stmt = (
            select(CareerPath.code)
            .where(CareerPath.is_active.is_(True))
            .order_by(CareerPath.code)
        )
        result = await self._db.execute(stmt)
        return list(result.scalars().all())

    async def create_session(self) -> Conversation:
        """Create a new conversation session pre-seeded with existing profile slots."""
        settings = get_settings()
        await check_daily_sessions(self._db, self._user_id, settings.daily_session_limit)
        initial_slots = await self._preload_profile_slots()
        conv = Conversation(
            user_id=self._user_id,
            status="active",
            state="collecting",
            slots=initial_slots,
        )
        self._db.add(conv)
        await self._db.flush()
        return conv

    async def list_sessions(self, include_completed: bool = False) -> list[Conversation]:
        """List user's conversations, most recent first."""
        stmt = (
            select(Conversation)
            .options(selectinload(Conversation.messages))
            .where(Conversation.user_id == self._user_id)
            .order_by(Conversation.started_at.desc())
        )
        if not include_completed:
            stmt = stmt.where(Conversation.status == "active")
        result = await self._db.execute(stmt)
        return list(result.scalars().all())

    async def get_session(self, conv_id: uuid.UUID) -> Conversation | None:
        """Get a conversation by ID, checking ownership."""
        stmt = (
            select(Conversation)
            .options(selectinload(Conversation.messages))
            .where(Conversation.id == conv_id, Conversation.user_id == self._user_id)
        )
        result = await self._db.execute(stmt)
        return result.scalar_one_or_none()

    async def _extract_turn(
        self, conv: Conversation, content: str, valid_paths: list[str]
    ) -> tuple[Intent, dict[str, object], str | None]:
        if self._langflow is not None:
            payload = json.dumps(
                {
                    "message": content,
                    "stage": conv.state,
                    "slots": conv.slots,
                    "valid_paths": valid_paths,
                }
            )
            try:
                res = await AiService(self._langflow, self._db).run_flow(
                    "slot-extractor",
                    payload,
                    session_id=str(conv.id),
                    conversation_id=str(conv.id),
                )
                parsed = SlotExtractorOutput.model_validate(extract_json(res.payload))
                return Intent(parsed.intent), parsed.slots_update, parsed.chosen_path
            except (LangflowUnavailableError, FlowOutputError, ValidationError, ValueError):
                pass

        stage = Stage(conv.state)
        text = content.strip()
        if stage is Stage.SUMMARIZING and text.lower() in _AFFIRMATIVE_REPLIES:
            return Intent.CONFIRM_SUMMARY, {}, None
        if stage is Stage.CHOOSING_PATH and text.upper() in valid_paths:
            return Intent.CHOOSE_PATH, {}, text.upper()
        return Intent.PROVIDE_INFO, {}, None

    async def _process_turn(
        self, conv: Conversation, content: str
    ) -> tuple[Message, dict[str, object], uuid.UUID | None]:
        if conv.status != "active":
            raise ValueError("Conversation is not active")
        if conv.state == "done":
            raise ValueError("Conversation already completed")
        if len(content) > 4000:
            raise ValueError("Message too long (max 4000 chars)")
        if detect_prompt_injection(content):
            raise ValueError("Message rejected by input filter")

        stmt = select(func.count()).where(
            Message.conversation_id == conv.id, Message.role == "user"
        )
        turns = (await self._db.execute(stmt)).scalar() or 0
        if turns >= get_settings().max_turns_per_session:
            raise ValueError("Maximum turns reached for this session")

        user_msg = Message(conversation_id=conv.id, role="user", content=content)
        self._db.add(user_msg)
        await self._db.flush()

        valid_paths = await self._load_valid_path_codes()
        intent, slots_update, chosen_path = await self._extract_turn(conv, content, valid_paths)

        merged_slots = dict(conv.slots)
        for key, value in slots_update.items():
            if value is not None:
                merged_slots[key] = value
        conv.slots = merged_slots

        stage = Stage(conv.state)
        next_stage, action = next_step(stage, conv.slots, intent, chosen_path, valid_paths)
        conv.state = next_stage.value

        roadmap_id: uuid.UUID | None = None
        if next_stage is Stage.GENERATING and action.path:
            roadmap = await RoadmapService(self._db, self._langflow).generate_roadmap(
                self._user_id, action.path, conversation_id=conv.id
            )
            roadmap_id = roadmap.id
            conv.state = Stage.DONE.value
            conv.status = "completed"
            conv.ended_at = datetime.now(UTC)

        response_text = self._generate_response(
            action, conv.slots, missing_slots(conv.slots), valid_paths, roadmap_id
        )
        response_text = filter_urls(response_text)

        assistant_msg = Message(conversation_id=conv.id, role="assistant", content=response_text)
        self._db.add(assistant_msg)
        await self._db.flush()

        return assistant_msg, dict(conv.slots), roadmap_id

    async def post_message(self, conv: Conversation, content: str) -> Message:
        """Process a user message and return the assistant response."""
        assistant_msg, _, _ = await self._process_turn(conv, content)
        return assistant_msg

    def _generate_response(
        self,
        action: Action,
        slots: dict[str, object],
        missing: list[str],
        valid_paths: list[str],
        roadmap_id: uuid.UUID | None = None,
    ) -> str:
        """Generate deterministic response text based on action."""
        if roadmap_id is not None:
            return "Roadmap karir kamu sudah siap dan tersimpan."
        if action.kind == ActionKind.ASK_SLOT:
            slot = action.slot or ""
            prompts = {
                "interests": "Apa bidang IT yang paling menarik bagi kamu?",
                "current_skills": "Skill apa saja yang sudah kamu miliki?",
                "work_style": "Kamu lebih suka kerja tim atau individu?",
                "hours_per_week": "Berapa jam per minggu bisa kamu alokasikan untuk belajar?",
                "internship_target": "Target magang kamu seperti apa?",
                "budget_pref": "Kamu preferensi budget untuk kursus atau sertifikasi?",
            }
            return prompts.get(slot, f"Tolong isi informasi tentang {slot}")

        if action.kind == ActionKind.SUMMARIZE:
            return f"Berikut ringkasan profil kamu: {slots}. Apakah sudah benar?"

        if action.kind == ActionKind.OFFER_PATHS:
            path_hint = ", ".join(valid_paths[:5]) if valid_paths else "CP-01..CP-11"
            return f"Berdasarkan profil kamu, silakan pilih satu kode jalur karir ({path_hint})."

        if action.kind == ActionKind.REDIRECT:
            return "Pertanyaan menarik! Tapi fokus dulu ke konsultasi ya."

        if action.kind == ActionKind.ANSWER_QUESTION:
            return "Baik, pertanyaan kamu akan saya jawab."

        if action.kind == ActionKind.GENERATE_ROADMAP:
            return "Roadmap sedang dibuat..."

        return "Terima kasih atas informasinya!"

    async def post_message_stream(self, conv: Conversation, content: str) -> AsyncIterator[str]:
        """Process turn and stream JSON SSE events (`token`, `slots`, `roadmap_ready`, `done`)."""
        assistant_msg, updated_slots, roadmap_id = await self._process_turn(conv, content)

        words = assistant_msg.content.split(" ")
        for idx, word in enumerate(words):
            chunk = word if idx == 0 else f" {word}"
            yield json.dumps({"type": "token", "data": chunk})

        yield json.dumps({"type": "slots", "data": updated_slots})
        if roadmap_id is not None:
            yield json.dumps({"type": "roadmap_ready", "data": {"roadmap_id": str(roadmap_id)}})
        yield json.dumps({"type": "done", "data": None})
