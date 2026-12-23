from fastapi.testclient import TestClient

from app.api import health
from app.main import app

client = TestClient(app)


def test_healthz_ok_when_database_up(monkeypatch) -> None:
    async def fake_db() -> bool:
        return True

    monkeypatch.setattr(health, "check_database", fake_db)
    response = client.get("/healthz")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_health_alias_ok_when_database_up(monkeypatch) -> None:
    async def fake_db() -> bool:
        return True

    monkeypatch.setattr(health, "check_database", fake_db)
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_healthz_degraded_when_database_down(monkeypatch) -> None:
    async def fake_db() -> bool:
        return False

    monkeypatch.setattr(health, "check_database", fake_db)
    response = client.get("/healthz")
    assert response.status_code == 503
    assert response.json()["database"] == "error"


def test_llm_health_reports_configured_providers() -> None:
    response = client.get("/healthz/llm")
    assert response.status_code == 200
    assert "active_provider" in response.json()


async def test_langflow_client_adds_id_token_when_enabled(monkeypatch) -> None:
    from app.ai.langflow import client as langflow_client
    from app.core.config import get_settings

    monkeypatch.setenv("LANGFLOW_USE_ID_TOKEN", "true")
    monkeypatch.setenv("LANGFLOW_API_KEY", "test-key")
    get_settings.cache_clear()
    langflow_client.get_langflow_client.cache_clear()
    try:
        shared = langflow_client.get_langflow_client()
        assert shared._id_token_provider is not None

        async def fake_token() -> str:
            return "oidc-token"

        custom = langflow_client.LangflowClient(get_settings(), id_token_provider=fake_token)
        headers = await custom.auth_headers()
        assert headers["X-Serverless-Authorization"] == "Bearer oidc-token"
        assert headers["x-api-key"] == "test-key"
    finally:
        langflow_client.get_langflow_client.cache_clear()
        get_settings.cache_clear()
