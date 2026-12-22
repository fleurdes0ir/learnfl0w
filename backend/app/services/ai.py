"""AI service layer - flow calls and logging."""

import time
from collections.abc import AsyncIterator

from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.langflow.client import (
    LangflowClient,
    LangflowUnavailableError,
    RunResult,
    StreamMeta,
)
from app.models.ai import AiRun


class AiService:
    """Wraps LangflowClient. Logs every call to ai_runs."""

    def __init__(self, client: LangflowClient, session: AsyncSession):
        self.client = client
        self.session = session

    async def run_flow(
        self,
        flow: str,
        input_value: str,
        session_id: str,
        conversation_id: str | None = None,
        tweaks: dict[str, object] | None = None,
        timeout: float | None = None,  # noqa: ASYNC109
    ) -> RunResult:
        """Call a non-stream flow and log the result."""
        start = time.monotonic()
        result: RunResult | None = None
        status = "failure"
        try:
            result = await self.client.run(
                flow, input_value, session_id, timeout=timeout, tweaks=tweaks
            )
            status = "success"
        except (LangflowUnavailableError, Exception):
            status = "failure"
            raise
        finally:
            latency_ms = int((time.monotonic() - start) * 1000)
            tokens_in, tokens_out = result.tokens if result is not None else (None, None)
            log_entry = AiRun(
                conversation_id=conversation_id,
                flow_name=flow,
                variant=result.variant if result is not None else "unknown",
                status=status,
                latency_ms=latency_ms,
                tokens_in=tokens_in,
                tokens_out=tokens_out,
                fallback_used=result.fallback_used if result is not None else False,
            )
            self.session.add(log_entry)
            await self.session.flush()

        return result

    async def stream_flow(
        self,
        flow: str,
        input_value: str,
        session_id: str,
        conversation_id: str | None = None,
        tweaks: dict[str, object] | None = None,
    ) -> AsyncIterator[str]:
        """Stream a flow and log variant, fallback, latency, and tokens when complete."""
        start = time.monotonic()
        meta = StreamMeta()
        status = "success"
        try:
            async for chunk in self.client.stream(
                flow, input_value, session_id, tweaks=tweaks, meta=meta
            ):
                yield chunk
        except (LangflowUnavailableError, Exception):
            status = "failure"
            raise
        finally:
            latency_ms = int((time.monotonic() - start) * 1000)
            log_entry = AiRun(
                conversation_id=conversation_id,
                flow_name=flow,
                variant=meta.variant,
                status=status,
                latency_ms=latency_ms,
                tokens_in=meta.tokens_in,
                tokens_out=meta.tokens_out,
                fallback_used=meta.fallback_used,
            )
            self.session.add(log_entry)
            await self.session.flush()
