"""Profile, courses, and transcript service layer (SPEC-003)."""

import csv
import difflib
import io
import re
import uuid
from datetime import UTC, datetime
from typing import cast

from pypdf import PdfReader
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.modules.catalog.models import Course
from app.modules.profile.models import StudentProfile, TranscriptEntry
from app.modules.profile.schemas import (
    Grade,
    InvalidCsvRow,
    ProfileInput,
    TranscriptEntryInput,
    TranscriptEntryResponse,
    TranscriptImportResult,
)

VALID_GRADES: frozenset[str] = frozenset({"A", "AB", "B", "BC", "C", "D", "E"})
_GRADE_TOKEN_RE = re.compile(r"\b(AB|BC|A|B|C|D|E)\b")


def parse_transcript_pdf(
    raw_bytes: bytes, courses: list[Course]
) -> tuple[list[TranscriptEntryInput], list[InvalidCsvRow]]:
    """Extract course entries and letter grades from a text-based PDF transcript."""
    try:
        reader = PdfReader(io.BytesIO(raw_bytes))
    except Exception:
        raise ValueError("Invalid PDF file") from None

    pages_text = "\n".join((page.extract_text() or "") for page in reader.pages)
    if not pages_text.strip():
        raise ValueError("PDF file contains no readable text (scanned image PDF is not supported)")

    sorted_courses = sorted(courses, key=lambda c: len(c.name), reverse=True)
    valid: list[TranscriptEntryInput] = []
    invalid: list[InvalidCsvRow] = []
    seen_ids: set[uuid.UUID] = set()

    for line_no, line in enumerate(pages_text.splitlines(), start=1):
        cleaned = line.strip()
        if not cleaned:
            continue
        low = cleaned.lower()
        matched_course = next(
            (c for c in sorted_courses if c.name.lower() in low or c.code.lower() in low),
            None,
        )
        if not matched_course or matched_course.id in seen_ids:
            continue

        remainder = re.sub(re.escape(matched_course.name), " ", cleaned, flags=re.IGNORECASE)
        remainder = re.sub(re.escape(matched_course.code), " ", remainder, flags=re.IGNORECASE)
        grade_match = _GRADE_TOKEN_RE.search(remainder.upper())
        if not grade_match:
            invalid.append(
                InvalidCsvRow(
                    line=line_no,
                    raw=cleaned[:120],
                    reason="Course matched but letter grade (A/AB/B/BC/C/D/E) was not found",
                )
            )
            continue

        seen_ids.add(matched_course.id)
        valid.append(
            TranscriptEntryInput(
                course_id=matched_course.id,
                grade_letter=cast(Grade, grade_match.group(1)),
                semester_taken=None,
            )
        )

    if not valid and not invalid:
        raise ValueError("No catalog courses found in PDF transcript")
    return valid, invalid


def parse_transcript_csv(
    content: str, courses: list[Course]
) -> tuple[list[TranscriptEntryInput], list[InvalidCsvRow]]:
    """Parse transcript CSV (`nama_matkul,nilai,semester`) and validate against courses."""
    if not content.strip():
        raise ValueError("CSV file is empty")

    reader = csv.DictReader(io.StringIO(content))
    if not reader.fieldnames:
        raise ValueError("CSV header is missing")

    headers = {h.strip().lower() for h in reader.fieldnames if h}
    if "nama_matkul" not in headers or "nilai" not in headers:
        raise ValueError("CSV must contain 'nama_matkul' and 'nilai' columns")

    by_name = {c.name.strip().lower(): c for c in courses}
    by_code = {c.code.strip().lower(): c for c in courses}
    norm_to_display = {c.name.strip().lower(): c.name for c in courses}
    norm_names = list(norm_to_display)

    valid: list[TranscriptEntryInput] = []
    invalid: list[InvalidCsvRow] = []
    seen_course_ids: set[uuid.UUID] = set()

    for line_no, raw_row in enumerate(reader, start=2):
        row = {k.strip().lower(): (v or "").strip() for k, v in raw_row.items() if k}
        nama = row.get("nama_matkul", "")
        nilai = row.get("nilai", "").upper()
        sem_raw = row.get("semester", "")
        raw_str = f"{nama},{nilai},{sem_raw}"

        course = by_name.get(nama.lower()) or by_code.get(nama.lower())
        if not course:
            matches = difflib.get_close_matches(nama.lower(), norm_names, n=3, cutoff=0.45)
            invalid.append(
                InvalidCsvRow(
                    line=line_no,
                    raw=raw_str,
                    reason="Course not found in catalog",
                    suggestions=[norm_to_display[m] for m in matches],
                )
            )
            continue

        if nilai not in VALID_GRADES:
            invalid.append(
                InvalidCsvRow(
                    line=line_no,
                    raw=raw_str,
                    reason=f"Invalid grade '{nilai}'",
                )
            )
            continue

        semester_taken: int | None = None
        if sem_raw:
            try:
                semester_taken = int(sem_raw)
            except ValueError:
                invalid.append(
                    InvalidCsvRow(line=line_no, raw=raw_str, reason="Semester must be an integer")
                )
                continue
            if not 1 <= semester_taken <= 8:
                invalid.append(
                    InvalidCsvRow(
                        line=line_no, raw=raw_str, reason="Semester must be between 1 and 8"
                    )
                )
                continue

        if course.id in seen_course_ids:
            invalid.append(
                InvalidCsvRow(line=line_no, raw=raw_str, reason="Duplicate course in CSV")
            )
            continue

        seen_course_ids.add(course.id)
        valid.append(
            TranscriptEntryInput(
                course_id=course.id,
                grade_letter=cast(Grade, nilai),
                semester_taken=semester_taken,
            )
        )

    return valid, invalid


class ProfileService:
    """Business logic for student profiles, courses, and transcripts."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def get_profile(self, user_id: uuid.UUID) -> StudentProfile | None:
        result = await self.db.execute(
            select(StudentProfile).where(StudentProfile.user_id == user_id)
        )
        return result.scalar_one_or_none()

    async def upsert_profile(self, user_id: uuid.UUID, data: ProfileInput) -> StudentProfile:
        profile = await self.get_profile(user_id)
        now = datetime.now(UTC)
        if profile is None:
            profile = StudentProfile(
                user_id=user_id,
                display_name=data.display_name,
                semester=data.semester,
                interests=data.interests,
                current_skills=data.current_skills,
                hours_per_week=data.hours_per_week,
                internship_target=data.internship_target,
                budget_pref=data.budget_pref,
                consent_at=now,
                updated_at=now,
            )
            self.db.add(profile)
        else:
            profile.display_name = data.display_name
            profile.semester = data.semester
            profile.interests = data.interests
            profile.current_skills = data.current_skills
            profile.hours_per_week = data.hours_per_week
            profile.internship_target = data.internship_target
            profile.budget_pref = data.budget_pref
            profile.updated_at = now

        await self.db.commit()
        await self.db.refresh(profile)
        return profile

    async def list_courses(self, mappable_only: bool = False) -> list[Course]:
        stmt = select(Course).order_by(Course.semester, Course.code)
        if mappable_only:
            stmt = stmt.where(Course.is_mappable.is_(True))
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def get_transcript(self, user_id: uuid.UUID) -> list[TranscriptEntryResponse]:
        stmt = (
            select(TranscriptEntry)
            .options(selectinload(TranscriptEntry.course))
            .where(TranscriptEntry.user_id == user_id)
        )
        result = await self.db.execute(stmt)
        entries = result.scalars().all()
        return [
            TranscriptEntryResponse(
                id=entry.id,
                course_id=entry.course_id,
                course_name=entry.course.name,
                grade_letter=cast(Grade, entry.grade_letter),
                semester_taken=entry.semester_taken,
                source="csv" if entry.source == "csv" else "manual",
            )
            for entry in entries
        ]

    async def replace_transcript(
        self,
        user_id: uuid.UUID,
        entries: list[TranscriptEntryInput],
        source: str = "manual",
    ) -> list[TranscriptEntryResponse]:
        deduped = {e.course_id: e for e in entries}
        if deduped:
            res = await self.db.execute(
                select(Course.id).where(Course.id.in_(list(deduped.keys())))
            )
            found_ids = set(res.scalars().all())
            missing = set(deduped.keys()) - found_ids
            if missing:
                raise ValueError("One or more course_id values do not exist")

        await self.db.execute(delete(TranscriptEntry).where(TranscriptEntry.user_id == user_id))
        for entry in deduped.values():
            self.db.add(
                TranscriptEntry(
                    user_id=user_id,
                    course_id=entry.course_id,
                    grade_letter=entry.grade_letter,
                    semester_taken=entry.semester_taken,
                    source=source,
                )
            )
        await self.db.commit()
        return await self.get_transcript(user_id)

    async def import_transcript_csv(
        self,
        user_id: uuid.UUID,
        raw_bytes: bytes,
        dry_run: bool = True,
        filename: str = "",
    ) -> TranscriptImportResult:
        courses = await self.list_courses(mappable_only=False)
        is_pdf = filename.lower().endswith(".pdf") or raw_bytes.startswith(b"%PDF")
        if is_pdf:
            valid, invalid = parse_transcript_pdf(raw_bytes, courses)
        else:
            try:
                content = raw_bytes.decode("utf-8-sig")
            except UnicodeDecodeError:
                raise ValueError("CSV file must be UTF-8 encoded") from None
            valid, invalid = parse_transcript_csv(content, courses)

        saved_count = 0
        if not dry_run and valid:
            existing_res = await self.db.execute(
                select(TranscriptEntry).where(
                    TranscriptEntry.user_id == user_id,
                    TranscriptEntry.course_id.in_([v.course_id for v in valid]),
                )
            )
            existing_by_course = {e.course_id: e for e in existing_res.scalars().all()}
            for item in valid:
                existing = existing_by_course.get(item.course_id)
                if existing:
                    existing.grade_letter = item.grade_letter
                    existing.semester_taken = item.semester_taken
                    existing.source = "csv"
                else:
                    self.db.add(
                        TranscriptEntry(
                            user_id=user_id,
                            course_id=item.course_id,
                            grade_letter=item.grade_letter,
                            semester_taken=item.semester_taken,
                            source="csv",
                        )
                    )
            await self.db.commit()
            saved_count = len(valid)

        return TranscriptImportResult(
            dry_run=dry_run,
            valid=valid,
            invalid=invalid,
            saved_count=saved_count,
        )
