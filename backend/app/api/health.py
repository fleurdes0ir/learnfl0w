"""Health endpoints (public)."""

import logging

import httpx
from fastapi import APIRouter
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.ai.langflow.circuit import CircuitState
from app.ai.langflow.client import get_langflow_client
from app.core.config import Settings, get_settings
from app.db.session import get_engine

router = APIRouter(tags=["Health"])
logger = logging.getLogger(__name__)


async def check_database() -> bool:
    try:
        async with get_engine().connect() as conn:
            await conn.execute(text("SELECT 1"))
    except Exception:
        return False
    return True


async def check_langflow_health(settings: Settings) -> dict[str, object]:
    """Probe Langflow /health_check endpoint."""
    try:
        headers = (
            await get_langflow_client().auth_headers() if settings.langflow_use_id_token else {}
        )
        async with httpx.AsyncClient(base_url=settings.langflow_base_url, timeout=5) as client:
            response = await client.get("/health_check", headers=headers)
            response.raise_for_status()
            return {"status": "ok", "details": response.json()}
    except Exception as e:
        logger.warning("Langflow health check failed: %s", e)
        return {"status": "error", "details": "langflow unreachable"}


@router.get("/health")
@router.get("/healthz")
async def get_health() -> JSONResponse:
    db_ok = await check_database()
    body = {
        "status": "ok" if db_ok else "degraded",
        "database": "ok" if db_ok else "error",
        "version": "0.1.0",
    }
    return JSONResponse(body, status_code=200 if db_ok else 503)


@router.get("/healthz/llm")
async def get_llm_health() -> dict[str, object]:
    """Report Langflow health and circuit breaker state per variant."""
    settings = get_settings()

    # Probe Langflow
    langflow_health = await check_langflow_health(settings)
    client = get_langflow_client()

    providers: dict[str, dict[str, str]] = {}
    for variant in [settings.llm_provider, settings.llm_fallback_provider]:
        breaker = client.breakers.get(variant)
        c_state = breaker.state if breaker else CircuitState.CLOSED
        providers[variant] = {
            "state": "degraded" if c_state is CircuitState.OPEN else "active",
            "circuit": c_state.value,
        }

    return {
        "langflow": langflow_health,
        "api_key_configured": bool(settings.langflow_api_key),
        "active_provider": settings.llm_provider,
        "providers": providers,
    }
