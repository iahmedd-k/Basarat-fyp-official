"""Authenticated market snapshot ingestion endpoint for external/off-cluster PSX pollers."""

from datetime import datetime, timezone
import hmac
import logging
from typing import Any

from fastapi import APIRouter, Header, HTTPException, status
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.redis import cache_get, cache_set, set_dataset_status_sync
from app.services.market_live_bus import publish_board_update_sync
from app.services.market_service import FALLBACK_TTL_SECONDS, MarketService

log = logging.getLogger(__name__)
router = APIRouter(prefix="/admin", tags=["Admin Market"])


class MarketSnapshotPayload(BaseModel):
    quotes: list[dict[str, Any]] = Field(default_factory=list)
    indices: list[dict[str, Any]] = Field(default_factory=list)


@router.post("/market-snapshot", include_in_schema=False)
async def ingest_market_snapshot(
    payload: MarketSnapshotPayload,
    x_ingest_token: str | None = Header(default=None, alias="X-Ingest-Token"),
):
    """Ingest a fresh PSX quotes/indices snapshot into Redis and broadcast over WebSocket."""
    settings = get_settings()
    expected = (settings.MARKET_INGEST_TOKEN or "").strip()
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Market ingest is not configured",
        )
    if not x_ingest_token or not hmac.compare_digest(x_ingest_token.strip(), expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid ingest token",
        )

    now_iso = datetime.now(timezone.utc).isoformat()
    quotes_count = 0
    indices_count = 0

    if payload.quotes:
        normalized = MarketService._normalize_quotes(payload.quotes)
        if normalized:
            prev = await cache_get("market:quotes:last_known") or []
            prev_sectors = {
                str(r.get("symbol", "")).upper(): r.get("sector")
                for r in prev
                if isinstance(r, dict) and r.get("sector")
            }
            for row in normalized:
                if not row.get("sector"):
                    row["sector"] = prev_sectors.get(row["symbol"]) or "Unclassified"

            live_ttl = max(600, int(getattr(settings, "MARKET_QUOTES_TTL_SECONDS", 90) or 90))
            await cache_set("market:quotes", normalized, live_ttl)
            await cache_set("market:quotes:last_known", normalized, FALLBACK_TTL_SECONDS)
            await cache_set("market:quotes:fetched_at", now_iso, FALLBACK_TTL_SECONDS)
            set_dataset_status_sync("market_quotes", "success")
            try:
                publish_board_update_sync(normalized, as_of=now_iso, is_stale=False)
            except Exception as exc:
                log.debug("Failed to broadcast ingested quotes: %s", exc)
            quotes_count = len(normalized)

    if payload.indices:
        await cache_set("market:indices", payload.indices, 600)
        await cache_set("market:indices:last_known", payload.indices, FALLBACK_TTL_SECONDS)
        await cache_set("market:indices:fetched_at", now_iso, FALLBACK_TTL_SECONDS)
        set_dataset_status_sync("market_indices", "success")
        indices_count = len(payload.indices)

    return {
        "status": "ok",
        "quotes_ingested": quotes_count,
        "indices_ingested": indices_count,
        "as_of": now_iso,
    }
