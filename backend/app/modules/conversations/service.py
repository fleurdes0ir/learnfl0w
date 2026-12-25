"""Conversation service (SPEC-005). Business logic for chat sessions."""

from __future__ import annotations

import json
import re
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
from app.ai.service import AiService
from app.core.config import get_settings
from app.modules.catalog.models import CareerPath
from app.modules.conversations.models import Conversation, Message
from app.modules.conversations.schemas import SlotExtractorOutput
from app.modules.profile.models import StudentProfile
from app.modules.roadmaps.service import RoadmapService

if TYPE_CHECKING:
    from app.ai.langflow.client import LangflowClient

_AFFIRMATIVE_REPLIES: frozenset[str] = frozenset(
    {"ya", "iya", "benar", "setuju", "ok", "oke", "lanjut", "confirm", "yes"}
)
_CP_CODE_RE = re.compile(r"\b(CP-\d{2})\b")


def _parse_slot_answer(slot: str, text: str) -> object:
    """Extract a structured slot value from raw user text for deterministic fallback."""
    cleaned = text.strip()
    if slot == "hours_per_week":
        match = re.search(r"\d+", cleaned)
        if match:
            return max(1, min(80, int(match.group(0))))
        return 10
    if slot == "budget_pref":
        low = cleaned.lower()
        if any(w in low for w in ("bayar", "berbayar", "paid", "boleh")) and "gratis" not in low:
            return "paid_ok"
        return "free"
    if slot in ("interests", "current_skills"):
        parts = [p.strip()[:60] for p in re.split(r"[,;\n]+", cleaned) if p.strip()]
        return parts[:10] if parts else [cleaned[:60]]
    return cleaned[:120]


_DOMAIN_SYNONYMS: tuple[tuple[frozenset[str], frozenset[str]], ...] = (
    (
        frozenset({"backend", "api", "microservices", "server", "database", "basis", "go"}),
        frozenset({"backend", "server", "api", "basis"}),
    ),
    (
        frozenset({"frontend", "web", "html", "css", "javascript", "react", "responsive"}),
        frozenset({"frontend", "web", "antarmuka", "responsif"}),
    ),
    (
        frozenset(
            {
                "sql",
                "excel",
                "spreadsheet",
                "visualisasi",
                "grafik",
                "statistik",
                "analytics",
                "analyst",
                "dashboard",
                "kpi",
                "bi",
                "bisnis",
            }
        ),
        frozenset({"data", "analyst", "analisis", "menganalisis"}),
    ),
    (
        frozenset({"ml", "ai", "machine", "deep", "nlp", "pytorch", "tensorflow", "model"}),
        frozenset({"ai", "machine", "learning"}),
    ),
    (
        frozenset(
            {"cloud", "devops", "docker", "kubernetes", "terraform", "ci", "cd", "linux", "sre"}
        ),
        frozenset({"cloud", "devops", "infrastruktur"}),
    ),
    (
        frozenset({"jaringan", "routing", "switching", "cisco", "tcp", "subnetting", "network"}),
        frozenset({"network", "jaringan"}),
    ),
    (
        frozenset(
            {
                "keamanan",
                "siber",
                "cyber",
                "cybersecurity",
                "pentest",
                "pentesting",
                "vulnerability",
                "soc",
                "owasp",
                "security",
                "incident",
                "insiden",
            }
        ),
        frozenset({"cybersecurity", "siber", "keamanan", "ancaman"}),
    ),
    (
        frozenset({"iot", "mikrokontroler", "arduino", "sensor", "mqtt", "embedded"}),
        frozenset({"iot", "sensor", "perangkat"}),
    ),
    (
        frozenset(
            {"ui", "ux", "figma", "wireframe", "prototyping", "desain", "design", "multimedia"}
        ),
        frozenset({"ui", "ux", "multimedia", "designer", "desain"}),
    ),
    (
        frozenset({"qa", "testing", "tester", "selenium", "postman", "kualitas", "quality"}),
        frozenset({"qa", "tester", "pengujian", "kualitas"}),
    ),
    (
        frozenset(
            {"fintech", "banking", "perbankan", "keuangan", "pembayaran", "finansial", "payment"}
        ),
        frozenset({"fintech", "banking", "keuangan", "perbankan"}),
    ),
)


def _rank_paths(
    paths: list[tuple[str, str, str]], slots: dict[str, object]
) -> list[tuple[str, str]]:
    """Rank active career paths with bilingual IT term expansion and name weighting."""
    raw_terms: list[str] = []
    for key in ("interests", "current_skills", "work_style"):
        val = slots.get(key)
        if isinstance(val, list):
            raw_terms.extend(str(item).lower() for item in val)
        elif isinstance(val, str):
            raw_terms.append(val.lower())
    base_tokens = {tok for phrase in raw_terms for tok in re.findall(r"[a-z0-9]{2,}", phrase)}

    expanded = set(base_tokens)
    for triggers, targets in _DOMAIN_SYNONYMS:
        if base_tokens & triggers:
            expanded.update(targets)

    scored: list[tuple[int, int, str, str]] = []
    for code, name, desc in paths:
        name_tokens = set(re.findall(r"[a-z0-9]{2,}", name.lower()))
        desc_tokens = set(re.findall(r"[a-z0-9]{2,}", desc.lower()))
        name_hits = len(expanded & name_tokens)
        desc_hits = len(expanded & desc_tokens)
        score = name_hits * 3 + desc_hits
        scored.append((-score, -name_hits, code, name))
    scored.sort()
    return [(code, name) for _, _, code, name in scored[:5]]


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

    async def _load_active_paths(self) -> list[tuple[str, str, str]]:
        stmt = (
            select(CareerPath.code, CareerPath.name, CareerPath.description)
            .where(CareerPath.is_active.is_(True))
            .order_by(CareerPath.code)
        )
        result = await self._db.execute(stmt)
        return [(code, name, desc) for code, name, desc in result.all()]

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

    def _has_langflow_key(self) -> bool:
        return self._langflow is not None and bool(get_settings().langflow_api_key)

    async def _extract_turn(
        self,
        conv: Conversation,
        content: str,
        active_paths: list[tuple[str, str, str]],
    ) -> tuple[Intent, dict[str, object], str | None]:
        valid_codes = [code for code, _, _ in active_paths]
        if self._has_langflow_key() and self._langflow is not None:
            payload = json.dumps(
                {
                    "message": content,
                    "current_slots": conv.slots,
                    "stage": conv.state,
                    "valid_path_codes": valid_codes,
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
        if stage is Stage.CHOOSING_PATH:
            match = _CP_CODE_RE.search(text.upper())
            if match and match.group(1) in valid_codes:
                return Intent.CHOOSE_PATH, {}, match.group(1)
            low = text.lower()
            for code, name, _ in active_paths:
                if name.lower() in low:
                    return Intent.CHOOSE_PATH, {}, code
        if stage is Stage.COLLECTING and text:
            missing = missing_slots(conv.slots)
            if missing:
                slot = missing[0]
                return Intent.PROVIDE_INFO, {slot: _parse_slot_answer(slot, text)}, None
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

        active_paths = await self._load_active_paths()
        valid_codes = [code for code, _, _ in active_paths]
        intent, slots_update, chosen_path = await self._extract_turn(conv, content, active_paths)

        merged_slots = dict(conv.slots)
        for key, value in slots_update.items():
            if value is not None:
                merged_slots[key] = value
        conv.slots = merged_slots

        stage = Stage(conv.state)
        next_stage, action = next_step(stage, conv.slots, intent, chosen_path, valid_codes)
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

        ranked_paths = _rank_paths(active_paths, conv.slots)
        response_text = await self._build_reply(
            conv, content, action, conv.slots, ranked_paths, roadmap_id
        )
        response_text = filter_urls(response_text)

        assistant_msg = Message(conversation_id=conv.id, role="assistant", content=response_text)
        self._db.add(assistant_msg)
        await self._db.flush()

        return assistant_msg, dict(conv.slots), roadmap_id

    async def _build_reply(
        self,
        conv: Conversation,
        user_message: str,
        action: Action,
        slots: dict[str, object],
        ranked_paths: list[tuple[str, str]],
        roadmap_id: uuid.UUID | None,
    ) -> str:
        if roadmap_id is not None:
            return "Roadmap karir kamu sudah siap dan tersimpan."

        if self._has_langflow_key() and self._langflow is not None:
            payload = json.dumps(
                {
                    "stage": conv.state,
                    "instruction": {"kind": action.kind.value, "slot": action.slot},
                    "known_slots": slots,
                    "missing_slots": missing_slots(slots),
                    "candidate_paths": [{"code": c, "name": n} for c, n in ranked_paths],
                    "message": user_message,
                }
            )
            try:
                res = await AiService(self._langflow, self._db).run_flow(
                    "consultant-reply",
                    payload,
                    session_id=str(conv.id),
                    conversation_id=str(conv.id),
                )
                if res.text.strip():
                    return res.text.strip()
            except (LangflowUnavailableError, FlowOutputError, ValueError):
                pass

        return self._generate_response(action, slots, ranked_paths, roadmap_id)

    async def post_message(self, conv: Conversation, content: str) -> Message:
        """Process a user message and return the assistant response."""
        assistant_msg, _, _ = await self._process_turn(conv, content)
        return assistant_msg

    def _generate_response(
        self,
        action: Action,
        slots: dict[str, object],
        ranked_paths: list[tuple[str, str]],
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
                "work_style": "Kamu lebih suka kerja tim, individu, atau praktik langsung?",
                "hours_per_week": "Berapa jam per minggu bisa kamu alokasikan untuk belajar?",
                "internship_target": "Target magang kamu seperti apa?",
                "budget_pref": "Preferensi budget kursus/sertifikasi: gratis atau berbayar?",
            }
            return prompts.get(slot, f"Tolong isi informasi tentang {slot}")

        if action.kind == ActionKind.SUMMARIZE:
            summary_parts = [f"{k}: {v}" for k, v in slots.items()]
            return (
                f"Ringkasan profil kamu -> {'; '.join(summary_parts)}. "
                "Apakah sudah benar? Ketik 'ya' untuk lanjut memilih jalur karir."
            )

        if action.kind == ActionKind.OFFER_PATHS:
            if ranked_paths:
                options = "; ".join(f"{code} ({name})" for code, name in ranked_paths)
                return (
                    f"Jalur karir yang paling sesuai: {options}. "
                    f"Ketik kode jalur pilihanmu (contoh: {ranked_paths[0][0]})."
                )
            return "Silakan ketik kode jalur karir pilihanmu (mis. CP-01)."

        if action.kind == ActionKind.REDIRECT:
            return "Pertanyaan menarik! Tapi fokus dulu ke konsultasi ya."

        if action.kind == ActionKind.ANSWER_QUESTION:
            return "Baik, pertanyaan kamu dicatat. Kita lanjutkan konsultasi karirmu."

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
