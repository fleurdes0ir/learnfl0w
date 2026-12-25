"""Profile, courses, and transcript endpoints (SPEC-003)."""

from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import CurrentUser
from app.db.session import get_session
from app.modules.profile.schemas import (
    CourseResponse,
    ProfileInput,
    ProfileResponse,
    TranscriptEntryInput,
    TranscriptEntryResponse,
    TranscriptImportResult,
)
from app.modules.profile.service import ProfileService

router = APIRouter(tags=["Profile"])

MAX_CSV_BYTES = 1_048_576  # 1 MiB
MAX_PDF_BYTES = 5_242_880  # 5 MiB


@router.get("/profile", response_model=ProfileResponse)
async def get_profile(
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> ProfileResponse:
    """Get current student's profile."""
    profile = await ProfileService(session).get_profile(user.id)
    if not profile:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Profile not found")
    return ProfileResponse.model_validate(profile)


@router.put("/profile", response_model=ProfileResponse)
async def put_profile(
    data: ProfileInput,
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> ProfileResponse:
    """Create or update current student's profile."""
    profile = await ProfileService(session).upsert_profile(user.id, data)
    return ProfileResponse.model_validate(profile)


@router.get("/courses", response_model=list[CourseResponse])
async def list_courses(
    session: Annotated[AsyncSession, Depends(get_session)],
    mappable_only: Annotated[bool, Query()] = False,
) -> list[CourseResponse]:
    """List catalog courses."""
    courses = await ProfileService(session).list_courses(mappable_only=mappable_only)
    return [CourseResponse.model_validate(c) for c in courses]


@router.get("/transcript", response_model=list[TranscriptEntryResponse])
async def get_transcript(
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> list[TranscriptEntryResponse]:
    """Get current student's transcript."""
    return await ProfileService(session).get_transcript(user.id)


@router.put("/transcript", response_model=list[TranscriptEntryResponse])
async def put_transcript(
    entries: list[TranscriptEntryInput],
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> list[TranscriptEntryResponse]:
    """Replace current student's transcript."""
    try:
        return await ProfileService(session).replace_transcript(user.id, entries)
    except ValueError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(e)) from None


@router.post("/transcript/import", response_model=TranscriptImportResult)
async def import_transcript_csv(
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
    file: Annotated[UploadFile, File(...)],
    dry_run: Annotated[bool, Query()] = True,
) -> TranscriptImportResult:
    """Import transcript from CSV (`nama_matkul,nilai,semester`) or PDF."""
    filename = file.filename or ""
    is_pdf = filename.lower().endswith(".pdf")
    limit = MAX_PDF_BYTES if is_pdf else MAX_CSV_BYTES
    raw_bytes = await file.read(limit + 1)
    if len(raw_bytes) > limit:
        label = "5 MiB" if is_pdf else "1 MiB"
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY, f"Transcript file exceeds {label} limit"
        )
    try:
        return await ProfileService(session).import_transcript_csv(
            user.id, raw_bytes, dry_run, filename=filename
        )
    except ValueError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(e)) from None
