"""FastAPI application factory."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import health
from app.api.internal_tools import router as internal_router
from app.api.v1.router import api_v1
from app.core.config import get_settings


def create_app() -> FastAPI:
    settings = get_settings()
    if settings.app_env != "local" and settings.jwt_secret.startswith("change-me"):
        raise RuntimeError("JWT_SECRET must be changed outside local environment")
    app = FastAPI(title="IT Career Compass API", version="0.1.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(health.router)
    app.include_router(api_v1)
    app.include_router(internal_router)
    return app


app = create_app()
