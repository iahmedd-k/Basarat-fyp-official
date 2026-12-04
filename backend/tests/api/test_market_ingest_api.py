from unittest.mock import AsyncMock

import pytest

from app.core.config import get_settings


async def test_market_ingest_returns_503_when_token_not_configured(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "MARKET_INGEST_TOKEN", "")
    resp = await client.post(
        "/api/v1/admin/market-snapshot",
        json={"quotes": [{"symbol": "SYS", "current": 118.0}]},
    )
    assert resp.status_code == 503


async def test_market_ingest_rejects_invalid_token(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "MARKET_INGEST_TOKEN", "test-secret-token-123")
    resp = await client.post(
        "/api/v1/admin/market-snapshot",
        headers={"X-Ingest-Token": "wrong-token"},
        json={"quotes": [{"symbol": "SYS", "current": 118.0}]},
    )
    assert resp.status_code == 401


async def test_market_ingest_normalizes_quotes_and_updates_caches(client, monkeypatch):
    import app.api.v1.admin.market_ingest as ingest_mod

    monkeypatch.setattr(get_settings(), "MARKET_INGEST_TOKEN", "test-secret-token-123")
    written = {}

    async def fake_cache_get(key):
        return [{"symbol": "SYS", "sector": "Technology"}] if key == "market:quotes:last_known" else None

    async def fake_cache_set(key, value, ttl=None):
        written[key] = (value, ttl)

    monkeypatch.setattr(ingest_mod, "cache_get", fake_cache_get)
    monkeypatch.setattr(ingest_mod, "cache_set", fake_cache_set)
    monkeypatch.setattr(ingest_mod, "set_dataset_status_sync", lambda *_args, **_kwargs: None)
    monkeypatch.setattr(ingest_mod, "publish_board_update_sync", lambda *_args, **_kwargs: True)

    resp = await client.post(
        "/api/v1/admin/market-snapshot",
        headers={"X-Ingest-Token": "test-secret-token-123"},
        json={
            "quotes": [
                {"symbol": "SYS", "ldcp": 112.18, "current": 118.01, "volume": 1200000, "open": None, "high": None, "low": None}
            ],
            "indices": [
                {"index": "KSE-100", "code": "KSE100", "current": 178000.0, "change": 500.0, "change_pct": 0.28, "high": 178500.0, "low": 177500.0}
            ],
        },
    )

    assert resp.status_code == 200
    body = resp.json()
    assert body["quotes_ingested"] == 1
    assert body["indices_ingested"] == 1
    assert "market:quotes" in written
    assert "market:quotes:last_known" in written
    assert "market:indices" in written
    stored_quote = written["market:quotes"][0][0]
    assert stored_quote["symbol"] == "SYS"
    assert stored_quote["current"] == 118.01
    assert stored_quote["open"] is None
