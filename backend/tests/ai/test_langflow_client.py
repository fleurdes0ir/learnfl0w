import httpx
import pytest
from pydantic import ValidationError

from app.ai.langflow.client import (
    FlowOutputError,
    LangflowClient,
    LangflowUnavailableError,
    extract_json,
    extract_text,
    extract_tokens,
    flow_name,
)
from app.core.config import Settings
from app.models.ai import AiRun
from app.services.ai import AiService


def run_payload(text: str) -> dict:
    return {"outputs": [{"outputs": [{"results": {"message": {"text": text}}}]}]}


def make_client(handler) -> LangflowClient:
    settings = Settings(
        llm_provider="vertex",
        llm_fallback_provider="aistudio",
        langflow_api_key="test-key",
        llm_circuit_failure_threshold=2,
    )
    http = httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://langflow")
    return LangflowClient(settings, http=http)


def test_flow_name_convention() -> None:
    assert flow_name("slot-extractor", "vertex") == "slot-extractor__vertex"
    assert flow_name("slot-extractor", "aistudio") == "slot-extractor__aistudio"


def test_rejects_removed_router_provider() -> None:
    with pytest.raises(ValidationError, match="vertex.*aistudio"):
        Settings(llm_provider="router")  # type: ignore[arg-type]
    with pytest.raises(ValidationError, match="vertex.*aistudio"):
        Settings(llm_fallback_provider="invalid")  # type: ignore[arg-type]


def test_extract_text_and_json() -> None:
    assert extract_text(run_payload("halo")) == "halo"
    assert extract_json(run_payload('{"intent": "provide_info"}')) == {"intent": "provide_info"}


def test_extract_rejects_bad_shapes() -> None:
    with pytest.raises(FlowOutputError):
        extract_text({"outputs": []})
    with pytest.raises(FlowOutputError):
        extract_json(run_payload("bukan json"))


FLOWS = [
    {"name": "slot-extractor__vertex", "id": "v1"},
    {"name": "slot-extractor__aistudio", "id": "a1"},
]


async def test_falls_back_to_aistudio_when_vertex_fails() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/v1/flows/":
            return httpx.Response(200, json=FLOWS)
        if request.url.path.endswith("/v1"):
            return httpx.Response(500)
        return httpx.Response(200, json=run_payload("{}"))

    client = make_client(handler)
    result = await client.run("slot-extractor", "{}", "session-1")
    assert result.variant == "aistudio" and result.fallback_used is True


async def test_raises_when_all_variants_fail() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/v1/flows/":
            return httpx.Response(200, json=FLOWS)
        return httpx.Response(503)

    client = make_client(handler)
    with pytest.raises(LangflowUnavailableError):
        await client.run("slot-extractor", "{}", "session-1")


async def test_open_circuit_skips_primary_variant() -> None:
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/v1/flows/":
            return httpx.Response(200, json=FLOWS)
        calls.append(request.url.path)
        if request.url.path.endswith("/v1"):
            return httpx.Response(500)
        return httpx.Response(200, json=run_payload("{}"))

    client = make_client(handler)
    for _ in range(2):  # threshold is 2: opens the vertex circuit
        await client.run("slot-extractor", "{}", "s")
    calls.clear()
    await client.run("slot-extractor", "{}", "s")
    assert all(path.endswith("/a1") for path in calls)


def test_extract_tokens_handles_common_shapes() -> None:
    assert extract_tokens({"usage_metadata": {"input_tokens": 120, "output_tokens": 45}}) == (
        120,
        45,
    )
    assert extract_tokens(
        {"outputs": [{"token_usage": {"prompt_tokens": 80, "completion_tokens": 20}}]}
    ) == (80, 20)
    assert extract_tokens({"outputs": []}) == (None, None)
    assert extract_tokens({"usage_metadata": {"input_tokens": True, "output_tokens": 5}}) == (
        None,
        5,
    )


class _FakeAiSession:
    def __init__(self) -> None:
        self.added: list[object] = []

    def add(self, obj: object) -> None:
        self.added.append(obj)

    async def flush(self) -> None:
        return None


async def test_ai_service_logs_variant_fallback_and_tokens_non_stream() -> None:
    payload = {
        "outputs": [
            {
                "outputs": [
                    {
                        "results": {"message": {"text": "{}"}},
                        "metadata": {"usage_metadata": {"input_tokens": 150, "output_tokens": 60}},
                    }
                ]
            }
        ]
    }

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/v1/flows/":
            return httpx.Response(200, json=FLOWS)
        if request.url.path.endswith("/v1"):
            return httpx.Response(500)
        return httpx.Response(200, json=payload)

    session = _FakeAiSession()
    await AiService(make_client(handler), session).run_flow("slot-extractor", "{}", "s1")  # type: ignore[arg-type]
    run = session.added[0]
    assert isinstance(run, AiRun)
    assert run.variant == "aistudio"
    assert run.fallback_used is True
    assert run.status == "success"
    assert run.tokens_in == 150
    assert run.tokens_out == 60


async def test_ai_service_logs_variant_fallback_and_tokens_stream() -> None:
    sse_body = (
        'data: {"event": "token", "data": {"chunk": "Halo"}}\n'
        'data: {"event": "end", "usage_metadata": {"input_tokens": 90, "output_tokens": 30}}\n'
    )

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/v1/flows/":
            return httpx.Response(200, json=FLOWS)
        if request.url.path.endswith("/v1"):
            return httpx.Response(503)
        return httpx.Response(200, text=sse_body)

    session = _FakeAiSession()
    chunks = [
        c
        async for c in AiService(make_client(handler), session).stream_flow(  # type: ignore[arg-type]
            "slot-extractor", "{}", "s2"
        )
    ]
    assert len(chunks) == 2
    run = session.added[0]
    assert isinstance(run, AiRun)
    assert run.variant == "aistudio"
    assert run.fallback_used is True
    assert run.status == "success"
    assert run.tokens_in == 90
    assert run.tokens_out == 30
