"""Roadmap endpoints (SPEC-006)."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.langflow.client import get_langflow_client
from app.auth.dependencies import CurrentUser
from app.db.session import get_session
from app.modules.roadmaps.schemas import (
    RoadmapDetail,
    RoadmapGenerateRequest,
    RoadmapPage,
    RoadmapProgressInput,
)
from app.modules.roadmaps.service import RoadmapService

router = APIRouter(prefix="/roadmaps", tags=["Roadmap"])


@router.get("", response_model=RoadmapPage)
async def list_roadmaps(
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> RoadmapPage:
    """List current user's roadmaps."""
    return await RoadmapService(session).list_roadmaps(user.id, page=page, page_size=page_size)


@router.post("", response_model=RoadmapDetail, status_code=status.HTTP_201_CREATED)
async def generate_roadmap(
    body: RoadmapGenerateRequest,
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> RoadmapDetail:
    """Generate and persist a roadmap (falls back to template if Langflow is unavailable)."""
    service = RoadmapService(session, langflow=get_langflow_client())
    try:
        roadmap = await service.generate_roadmap(
            user.id, body.career_path_code, conversation_id=body.conversation_id
        )
    except ValueError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(e)) from None
    detail = await service.get_roadmap(user.id, roadmap.id)
    if not detail:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Roadmap not found")
    return detail


@router.get("/{roadmap_id}", response_model=RoadmapDetail)
async def get_roadmap(
    roadmap_id: UUID,
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> RoadmapDetail:
    """Get roadmap detail with completed node IDs."""
    detail = await RoadmapService(session).get_roadmap(user.id, roadmap_id)
    if not detail:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Roadmap not found")
    return detail


@router.put("/{roadmap_id}/progress", status_code=status.HTTP_204_NO_CONTENT)
async def update_roadmap_progress(
    roadmap_id: UUID,
    body: RoadmapProgressInput,
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> None:
    """Mark a roadmap node as completed or not completed."""
    ok = await RoadmapService(session).set_node_progress(
        user.id, roadmap_id, body.node_id, body.completed
    )
    if not ok:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Roadmap or node not found")


@router.delete("/{roadmap_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_roadmap(
    roadmap_id: UUID,
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> None:
    """Delete a roadmap owned by the current user."""
    ok = await RoadmapService(session).delete_roadmap(user.id, roadmap_id)
    if not ok:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Roadmap not found")
