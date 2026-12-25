"""Link checker service: verify certification and material URLs."""

import asyncio
import logging
from datetime import date

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.catalog.models import Certification, LearningMaterial

logger = logging.getLogger(__name__)


class LinkChecker:
    """Check URLs for certifications and learning materials."""

    def __init__(
        self,
        db: AsyncSession,
        timeout: float = 10.0,
        max_concurrent: int = 5,
        verify_days: int = 90,
    ):
        self.db = db
        self.timeout = timeout
        self.max_concurrent = max_concurrent
        self.verify_days = verify_days
        self.checked = 0
        self.failed = 0
        self.marked_review = 0

    async def check_url(self, url: str, client: httpx.AsyncClient | None = None) -> bool:
        """Check if URL is accessible (HEAD or GET)."""
        if client is None:
            async with httpx.AsyncClient(timeout=self.timeout) as temp_client:
                return await self.check_url(url, temp_client)
        try:
            # Try HEAD first (faster)
            resp = await client.head(url, follow_redirects=True)
            if resp.status_code < 400:
                return True
            # Fallback to GET if HEAD not allowed
            resp = await client.get(url, follow_redirects=True)
            return resp.status_code < 400
        except Exception as e:
            logger.debug(f"URL check failed: {url} - {e}")
            return False

    async def _check_item(
        self,
        client: httpx.AsyncClient,
        item: Certification | LearningMaterial,
        label: str,
    ) -> None:
        """Check item URL and update verification status without clobbering dead dates."""
        self.checked += 1
        is_ok = await self.check_url(item.url, client)
        if is_ok:
            item.last_verified_at = date.today()
            if item.status == "needs_review":
                item.status = "active"
            return

        logger.warning(f"{label} {item.code} URL dead: {item.url}")
        item.status = "needs_review"
        self.failed += 1
        self.marked_review += 1

    async def run(self) -> dict[str, int]:
        """Check all certifications and materials with active or needs_review status."""
        logger.info("Starting link check...")

        certs_result = await self.db.execute(
            select(Certification).where(Certification.status.in_(["active", "needs_review"]))
        )
        certs = list(certs_result.scalars().all())

        materials_result = await self.db.execute(
            select(LearningMaterial).where(LearningMaterial.status.in_(["active", "needs_review"]))
        )
        materials = list(materials_result.scalars().all())

        logger.info(f"Checking {len(certs)} certifications and {len(materials)} materials")

        semaphore = asyncio.Semaphore(self.max_concurrent)

        async def check_with_limit(
            client: httpx.AsyncClient,
            item: Certification | LearningMaterial,
            label: str,
        ) -> None:
            async with semaphore:
                await self._check_item(client, item, label)

        async with httpx.AsyncClient(timeout=self.timeout) as client:
            tasks = [check_with_limit(client, c, "Certification") for c in certs] + [
                check_with_limit(client, m, "Material") for m in materials
            ]
            await asyncio.gather(*tasks, return_exceptions=True)

        await self.db.commit()

        logger.info(
            f"Link check complete: {self.checked} checked, {self.failed} failed, "
            f"{self.marked_review} marked for review"
        )

        return {
            "checked": self.checked,
            "failed": self.failed,
            "marked_review": self.marked_review,
        }
