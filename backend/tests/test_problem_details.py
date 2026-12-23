"""Tests for RFC 9457 Problem Details error responses."""

from httpx import ASGITransport, AsyncClient

from app.main import PROBLEM_JSON, create_app


async def test_404_returns_problem_json() -> None:
    app = create_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        resp = await ac.get("/api/v1/does-not-exist")
    assert resp.status_code == 404
    assert resp.headers["content-type"].startswith(PROBLEM_JSON)
    body = resp.json()
    assert body == {
        "type": "about:blank",
        "title": "Not Found",
        "status": 404,
        "detail": "Not Found",
        "instance": "/api/v1/does-not-exist",
    }


async def test_401_returns_problem_json() -> None:
    app = create_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        resp = await ac.get("/api/v1/roadmaps")
    assert resp.status_code == 401
    assert resp.headers["content-type"].startswith(PROBLEM_JSON)
    body = resp.json()
    assert body["type"] == "about:blank"
    assert body["title"] == "Unauthorized"
    assert body["status"] == 401
    assert body["instance"] == "/api/v1/roadmaps"
    assert "detail" in body


async def test_422_validation_error_returns_problem_json_with_errors() -> None:
    app = create_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        resp = await ac.post("/api/v1/auth/login", json={"email": "not-an-email"})
    assert resp.status_code == 422
    assert resp.headers["content-type"].startswith(PROBLEM_JSON)
    body = resp.json()
    assert body["type"] == "about:blank"
    assert body["title"] == "Validation Error"
    assert body["status"] == 422
    assert body["detail"] == "Request validation failed"
    assert body["instance"] == "/api/v1/auth/login"
    assert isinstance(body["errors"], list)
    assert len(body["errors"]) >= 1
    assert {"field", "message"} <= set(body["errors"][0].keys())


async def test_500_unhandled_exception_returns_problem_json_without_traceback() -> None:
    app = create_app()

    @app.get("/_test/boom")
    async def boom() -> dict[str, str]:
        raise RuntimeError("sensitive internal detail")

    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        resp = await ac.get("/_test/boom")
    assert resp.status_code == 500
    assert resp.headers["content-type"].startswith(PROBLEM_JSON)
    body = resp.json()
    assert body == {
        "type": "about:blank",
        "title": "Internal Server Error",
        "status": 500,
        "detail": "An unexpected error occurred",
        "instance": "/_test/boom",
    }
    assert "sensitive" not in resp.text
