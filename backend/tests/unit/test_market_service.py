from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from app.services.market_service import MarketService


def test_normalize_quotes_marks_zero_ohlc_as_unavailable():
    rows = [{
        "symbol": "HBL",
        "open": 0,
        "high": 0,
        "low": 0,
        "current": 304.12,
        "ldcp": 303.3,
        "change": 0.82,
        "change_pct": 0.27,
    }]

    result = MarketService._normalize_quotes(rows)

    assert result[0]["open"] is None
    assert result[0]["high"] is None
    assert result[0]["low"] is None
    assert result[0]["change"] == 0.82
    assert result[0]["change_pct"] == 0.27


def test_normalize_quotes_keeps_reported_positive_ohlc():
    rows = [{
        "symbol": "HBL",
        "open": 302,
        "high": 305,
        "low": 301,
        "current": 304.12,
        "ldcp": 303.3,
    }]

    result = MarketService._normalize_quotes(rows)

    assert (result[0]["open"], result[0]["high"], result[0]["low"]) == (302, 305, 301)


def test_normalize_quotes_marks_zero_current_and_change_unavailable():
    rows = [{"symbol": "AAL", "ldcp": 16, "current": 0, "change": 0, "change_pct": 0, "volume": 0}]

    result = MarketService._normalize_quotes(rows)

    assert result[0]["current"] is None
    assert result[0]["change"] is None
    assert result[0]["change_pct"] is None


def test_normalize_quotes_preserves_missing_metadata_without_failing_response_schema():
    from app.schemas.market import MarketQuoteItem

    rows = [{
        "symbol": "AAL",
        "sector": None,
        "ldcp": 16,
        "current": 0,
        "open": 0,
        "high": 0,
        "low": 0,
        "change": 0,
        "change_pct": 0,
        "volume": None,
        "market_cap_m": 0,
    }]

    normalized = MarketService._normalize_quotes(rows)
    response_item = MarketQuoteItem.model_validate(normalized[0])

    assert response_item.sector == ""
    assert response_item.current == 0.0
    assert response_item.open == 0.0
    assert response_item.volume == 0
    assert response_item.market_cap_m == 0.0


async def test_top_losers_excludes_zero_volume_stale_quotes(monkeypatch):
    service = MarketService()
    monkeypatch.setattr(service, "get_market_data", AsyncMock(return_value=[
        {"symbol": "SWL", "ldcp": 316.53, "current": 44, "change_pct": -86.1, "volume": 0},
        {"symbol": "GOOD", "ldcp": 100, "current": 90, "change_pct": -10, "volume": 1000},
    ]))

    result = await service.get_top_losers()

    assert [row["symbol"] for row in result] == ["GOOD"]


async def test_top_movers_exclude_quote_only_symbols_without_history(monkeypatch):
    service = MarketService()
    quotes = [
        {"symbol": "GCWL", "ldcp": 10, "current": 11, "change_pct": 10, "volume": 100},
        {"symbol": "GCWLR", "ldcp": 1, "current": 2, "change_pct": 100, "volume": 100},
        {"symbol": "WASL", "ldcp": 10, "current": 9, "change_pct": -10, "volume": 100},
        {"symbol": "WASLR", "ldcp": 1, "current": 0.01, "change_pct": -99, "volume": 100},
    ]
    monkeypatch.setattr(service, "get_market_data", AsyncMock(return_value=quotes))

    gainers = await service.get_top_gainers(history_symbols={"GCWL", "WASL"})
    losers = await service.get_top_losers(history_symbols={"GCWL", "WASL"})

    assert [row["symbol"] for row in gainers] == ["GCWL", "WASL"]
    assert [row["symbol"] for row in losers] == ["WASL", "GCWL"]


def test_screener_fallback_does_not_fabricate_ohlc_from_current_price(monkeypatch):
    import pandas as pd
    import app.services.market_service as ms

    html = """
    <html><body><table>
      <tr><th>Symbol</th><th>Price</th><th>Change (%)</th><th>Sector</th><th>30D Volume Avg.</th></tr>
      <tr><td>SYS</td><td>112.13</td><td>0.34%</td><td>Technology</td><td>1,215,838</td></tr>
    </table></body></html>
    """
    monkeypatch.setattr(ms, "pypsx_toolkit", None)
    monkeypatch.setattr(
        ms.httpx,
        "get",
        lambda *_args, **_kwargs: type("Resp", (), {"status_code": 200, "text": html})(),
    )

    frame = MarketService._fetch_market_watch_frame()

    assert frame is not None
    assert float(frame.loc["SYS", "CURRENT"]) == 112.13
    assert pd.isna(frame.loc["SYS", "OPEN"])
    assert pd.isna(frame.loc["SYS", "HIGH"])
    assert pd.isna(frame.loc["SYS", "LOW"])


def test_market_watch_stops_same_host_fallbacks_after_rate_limit(monkeypatch):
    import app.services.market_service as market_module

    def denied(*_args, **_kwargs):
        exc = RuntimeError("HTTP 429")
        exc.response = SimpleNamespace(status_code=429)
        raise exc

    class FakeToolkit:
        market_watch = staticmethod(denied)

        @staticmethod
        def index_constituents(*_args, **_kwargs):
            pytest.fail("Do not retry PSX through another client after HTTP 429")

    monkeypatch.setattr(market_module, "pypsx_toolkit", FakeToolkit)
    monkeypatch.setattr(
        market_module.httpx,
        "get",
        lambda *_args, **_kwargs: pytest.fail("Do not retry PSX through the screener after HTTP 429"),
    )

    with pytest.raises(market_module.PSXAccessDeniedError, match="HTTP 429"):
        MarketService._fetch_market_watch_frame()


def test_market_watch_stops_same_host_fallbacks_after_transport_failure(monkeypatch):
    import app.services.market_service as market_module

    def unavailable(*_args, **_kwargs):
        raise ConnectionError("remote end closed connection")

    class FakeToolkit:
        market_watch = staticmethod(unavailable)

        @staticmethod
        def index_constituents(*_args, **_kwargs):
            pytest.fail("Do not retry PSX through another client after a transport failure")

    monkeypatch.setattr(market_module, "pypsx_toolkit", FakeToolkit)
    monkeypatch.setattr(
        market_module.httpx,
        "get",
        lambda *_args, **_kwargs: pytest.fail("Do not retry PSX through the screener after a transport failure"),
    )

    with pytest.raises(market_module.PSXSourceUnavailableError, match="source unavailable"):
        MarketService._fetch_market_watch_frame()
