"""FastAPI application factory."""

from http import HTTPStatus

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api import health
from app.api.internal_tools import router as internal_router
from app.api.v1.router import api_v1
from app.core.config import get_settings

PROBLEM_JSON = "application/problem+json"


def _status_phrase(status_code: int) -> str:
    try:
        return HTTPStatus(status_code).phrase
    except ValueError:
        return "Error"


def _register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        phrase = _status_phrase(exc.status_code)
        detail = str(exc.detail) if exc.detail is not None else phrase
        return JSONResponse(
            status_code=exc.status_code,
            headers=exc.headers,
            media_type=PROBLEM_JSON,
            content={
                "type": "about:blank",
                "title": phrase,
                "status": exc.status_code,
                "detail": detail,
                "instance": str(request.url.path),
            },
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        errors = [
            {
                "field": ".".join(str(part) for part in err.get("loc", ())),
                "message": str(err.get("msg", "")),
            }
            for err in exc.errors()
        ]
        return JSONResponse(
            status_code=422,
            media_type=PROBLEM_JSON,
            content={
                "type": "about:blank",
                "title": "Validation Error",
                "status": 422,
                "detail": "Request validation failed",
                "instance": str(request.url.path),
                "errors": errors,
            },
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, _exc: Exception) -> JSONResponse:
        return JSONResponse(
            status_code=500,
            media_type=PROBLEM_JSON,
            content={
                "type": "about:blank",
                "title": "Internal Server Error",
                "status": 500,
                "detail": "An unexpected error occurred",
                "instance": str(request.url.path),
            },
        )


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
    _register_exception_handlers(app)
    app.include_router(health.router)
    app.include_router(api_v1)
    app.include_router(internal_router)
    return app


app = create_app()
