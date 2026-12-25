"""Unit tests for LinkChecker HTTP probing and status/date updates."""

from datetime import date
from types import SimpleNamespace

import httpx

from app.modules.catalog.link_checker import LinkChecker


async def test_check_url_head_and_get_fallback() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/ok":
            return httpx.Response(200)
        if request.url.path == "/head-blocked":
            return httpx.Response(405 if request.method == "HEAD" else 200)
        return httpx.Response(404)

    checker = LinkChecker(db=SimpleNamespace())
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        assert await checker.check_url("https://example.com/ok", client) is True
        assert await checker.check_url("https://example.com/head-blocked", client) is True
        assert await checker.check_url("https://example.com/dead", client) is False


async def test_check_item_recovers_healthy_and_preserves_dead_date() -> None:
    old_date = date(2025, 1, 1)

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200 if request.url.path == "/alive" else 404)

    healthy = SimpleNamespace(
        code="C-1",
        url="https://example.com/alive",
        status="needs_review",
        last_verified_at=old_date,
    )
    dead = SimpleNamespace(
        code="C-2",
        url="https://example.com/dead",
        status="active",
        last_verified_at=old_date,
    )

    checker = LinkChecker(db=SimpleNamespace())
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        await checker._check_item(client, healthy, "Certification")
        await checker._check_item(client, dead, "Certification")

    assert healthy.status == "active"
    assert healthy.last_verified_at == date.today()
    assert dead.status == "needs_review"
    assert dead.last_verified_at == old_date
    assert checker.checked == 2
    assert checker.failed == 1
    assert checker.marked_review == 1
