import asyncio
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from types import ModuleType, SimpleNamespace

import pandas as pd
import requests
import pytest

import app.data.scraper.ohlcv as ohlcv
import app.data.scraper.run_after_close as after_close
from app.data.scraper import run_scrape
from app.celery_app import celery
from app.tasks import daily_workflow


def test_daily_pipeline_is_scheduled_at_six_pm():
    schedule = celery.conf.beat_schedule["daily-workflow"]["schedule"]

    assert celery.conf.timezone == "Asia/Karachi"
    assert (schedule.hour, schedule.minute, schedule.day_of_week) == (
        {18},
        {0},
        {1, 2, 3, 4, 5},
    )


def test_development_worker_consumes_all_routed_queues():
    compose_file = Path(__file__).resolve().parents[2] / "docker-compose.yml"
    compose_text = compose_file.read_text(encoding="utf-8")
    required_queues = (
        "health",
        "default",
        "market-live",
        "news",
        "fundamentals",
        "ml-training",
        "data-pipeline",
    )

    assert "--queues=" + ",".join(required_queues) in compose_text
    assert celery.conf.task_routes[
        "app.tasks.portfolio_tasks.precompute_all_portfolio_performance"
    ] == {"queue": "data-pipeline"}
    assert celery.conf.task_routes[
        "app.tasks.risk_tasks.check_all_portfolios_risk_breaches"
    ] == {"queue": "data-pipeline"}


def test_post_market_jobs_are_chained_after_daily_pipeline(monkeypatch):
    class FridayDateTime(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls(2026, 10, 2, 18, 0, tzinfo=tz)

    class Redis:
        def set(self, key, value, *, nx=False, ex=None):
            assert key == "jobs:daily-workflow:dispatch-lock"
            assert (value, nx, ex) == ("1", True, 21600)
            return True

        def delete(self, key):
            assert key == "jobs:daily-workflow:dispatch-lock"

    class FakeTask:
        def __init__(self, name):
            self.name = name

        def si(self):
            return self.name

    class Workflow:
        def __init__(self, tasks):
            self.tasks = tasks

        def apply_async(self):
            return SimpleNamespace(id="daily-pipeline-id")

    from app.tasks import portfolio_tasks, recommendation_cache, risk_tasks, sentiment_tasks

    core_task_names = (
        "update-market-data",
        "warm-technical-indicators",
        "generate-features",
        "generate-predictions",
        "evaluate-pending",
    )
    core_task_attrs = (
        "update_market_data_task",
        "warm_technical_indicators_task",
        "generate_features_task",
        "generate_predictions_task",
        "evaluate_pending_predictions_task",
    )
    for attr, task_name in zip(core_task_attrs, core_task_names):
        monkeypatch.setattr(daily_workflow, attr, FakeTask(task_name))
    monkeypatch.setattr(sentiment_tasks, "aggregate_sentiment_task", FakeTask("sentiment"))
    monkeypatch.setattr(
        recommendation_cache, "refresh_recommendations_task", FakeTask("recommendations")
    )
    monkeypatch.setattr(
        portfolio_tasks,
        "precompute_all_portfolio_performance",
        FakeTask("portfolio-precomputation"),
    )
    monkeypatch.setattr(
        risk_tasks,
        "check_all_portfolios_risk_breaches",
        FakeTask("portfolio-risk-checks"),
    )
    monkeypatch.setattr(daily_workflow, "datetime", FridayDateTime)
    monkeypatch.setattr(asyncio, "run", lambda coroutine: (coroutine.close(), False)[1])
    monkeypatch.setattr("app.core.redis.get_sync_redis_client", lambda: Redis())

    dispatched = {}

    def make_chain(*tasks):
        dispatched["tasks"] = tasks
        return Workflow(tasks)

    monkeypatch.setattr(daily_workflow, "chain", make_chain)

    result = daily_workflow.run_daily_pipeline.run()

    assert result == {"status": "dispatched", "group_id": "daily-pipeline-id"}
    assert dispatched["tasks"] == (
        *core_task_names,
        "sentiment",
        "recommendations",
        "portfolio-precomputation",
        "portfolio-risk-checks",
    )
    assert "precompute-portfolio-performance" not in celery.conf.beat_schedule
    assert "daily-risk-threshold-monitoring" not in celery.conf.beat_schedule


def test_morning_market_intelligence_is_scheduled_before_market_open():
    schedule = celery.conf.beat_schedule["morning-market-intelligence-refresh"]["schedule"]

    assert (schedule.hour, schedule.minute, schedule.day_of_week) == (
        {5},
        {30},
        {1, 2, 3, 4, 5},
    )


def test_morning_market_intelligence_dispatches_forecasts_then_recommendations(monkeypatch):
    class FridayDateTime(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls(2026, 10, 2, 5, 30, tzinfo=tz)

    class Redis:
        def __init__(self):
            self.values = {}

        def set(self, key, value, *, ex, nx=False):
            if key.startswith("jobs:morning-market-intelligence:20"):
                assert nx is True
            self.values[key] = (value, ex)
            return True

        def delete(self, key):
            self.values.pop(key, None)

    class FakeTask:
        def __init__(self, name):
            self.name = name

        def si(self, *args, **kwargs):
            return (self.name, *args, kwargs) if kwargs else (self.name, *args)

    class Workflow:
        def __init__(self, tasks):
            self.tasks = tasks

        def apply_async(self):
            return SimpleNamespace(id="morning-refresh-id")

    redis = Redis()
    dispatched = {}
    monkeypatch.setattr(daily_workflow, "datetime", FridayDateTime)
    monkeypatch.setattr(asyncio, "run", lambda coroutine: (coroutine.close(), False)[1])
    monkeypatch.setattr("app.core.redis.get_sync_redis_client", lambda: redis)
    monkeypatch.setattr(
        "app.core.redis.set_dataset_status_sync", lambda *_args, **_kwargs: None
    )
    monkeypatch.setattr(
        daily_workflow, "generate_predictions_task", FakeTask("forecasts")
    )
    monkeypatch.setattr(
        "app.tasks.refresh_market_cache.refresh_market_cache",
        FakeTask("market-cache"),
    )
    from app.tasks import recommendation_cache

    monkeypatch.setattr(
        recommendation_cache, "refresh_recommendations_task", FakeTask("recommendations")
    )
    monkeypatch.setattr(
        daily_workflow,
        "mark_morning_market_intelligence_success",
        FakeTask("mark-success"),
        raising=False,
    )

    def make_chain(*tasks):
        dispatched["tasks"] = tasks
        return Workflow(tasks)

    monkeypatch.setattr(daily_workflow, "chain", make_chain)

    result = daily_workflow.run_morning_market_intelligence.run()

    assert result == {"status": "dispatched", "group_id": "morning-refresh-id"}
    assert dispatched["tasks"] == (
        (
            "market-cache",
            {
                "refresh_reference": True,
                "refresh_constituents": True,
                "require_complete": True,
            },
        ),
        ("forecasts",),
        ("recommendations",),
        ("mark-success", "2026-10-02"),
    )
    assert redis.values == {
        "jobs:morning-market-intelligence:2026-10-02": ("1", 12 * 60 * 60),
        "jobs:morning-market-intelligence:status:2026-10-02": (
            "pending",
            36 * 60 * 60,
        ),
    }


@pytest.mark.parametrize(
    ("holiday_check", "expected_reason"),
    [
        (True, "exchange_holiday"),
        (RuntimeError("calendar unavailable"), "holiday_check_unavailable"),
    ],
)
def test_daily_pipeline_does_not_dispatch_on_holidays_or_calendar_errors(
    monkeypatch, holiday_check, expected_reason
):
    class FridayDateTime(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls(2026, 10, 2, 16, 35, tzinfo=tz)

    def check_holiday(coroutine):
        coroutine.close()
        if isinstance(holiday_check, Exception):
            raise holiday_check
        return holiday_check

    monkeypatch.setattr(daily_workflow, "datetime", FridayDateTime)
    monkeypatch.setattr(asyncio, "run", check_holiday)

    result = daily_workflow.run_daily_pipeline.run()

    assert result == {"status": "skipped", "reason": expected_reason}


def test_primary_ohlcv_fetch_normalizes_and_sorts_source_data(monkeypatch):
    source = ModuleType("psx")
    source_frame = pd.DataFrame(
        {
            "Date": pd.to_datetime(["2026-01-02", "2026-01-01"]),
            "Open": [11.0, 10.0],
            "High": [12.0, 11.0],
            "Low": [10.0, 9.0],
            "Close": [11.5, 10.5],
            "Volume": [200, 100],
        }
    )
    source.stocks = lambda *_args, **_kwargs: source_frame.copy()
    monkeypatch.setitem(sys.modules, "psx", source)

    result = ohlcv.fetch_ohlcv(
        "TESTPSX",
        start=date(2026, 1, 1),
        end=date(2026, 1, 2),
    )

    assert list(result.columns) == ["date", "open", "high", "low", "close", "volume"]
    assert list(result["date"].dt.strftime("%Y-%m-%d")) == ["2026-01-01", "2026-01-02"]
    assert list(result["close"]) == [10.5, 11.5]


def test_ohlcv_switches_to_yahoo_after_psx_rate_limit(monkeypatch):
    requested_symbols = []

    def denied(symbol, **_kwargs):
        requested_symbols.append(symbol)
        exc = RuntimeError("PSX HTTP 429")
        exc.response = SimpleNamespace(status_code=429)
        raise exc

    source = ModuleType("psx")
    source.stocks = denied
    yahoo_frame = pd.DataFrame(
        {
            "date": pd.to_datetime(["2026-01-02"]),
            "open": [10.0],
            "high": [11.0],
            "low": [9.0],
            "close": [10.5],
            "volume": [100],
        }
    )
    monkeypatch.setattr(ohlcv, "_PSX_ACCESS_DENIED", False)
    monkeypatch.setitem(sys.modules, "psx", source)
    monkeypatch.setattr(ohlcv, "fetch_yahoo_ohlcv", lambda *_args, **_kwargs: yahoo_frame)

    first = ohlcv.fetch_ohlcv("AAA", start=date(2026, 1, 1), end=date(2026, 1, 3))
    second = ohlcv.fetch_ohlcv("BBB", start=date(2026, 1, 1), end=date(2026, 1, 3))

    assert len(first) == len(second) == 1
    assert requested_symbols == ["AAA"]
    assert ohlcv.psx_access_denied()


def test_ohlcv_pauses_psx_after_transport_failure(monkeypatch):
    requested_symbols = []

    def unavailable(symbol, **_kwargs):
        requested_symbols.append(symbol)
        raise requests.exceptions.ConnectionError("remote end closed connection")

    source = ModuleType("psx")
    source.stocks = unavailable
    yahoo_frame = pd.DataFrame(
        {
            "date": pd.to_datetime(["2026-01-02"]),
            "open": [10.0],
            "high": [11.0],
            "low": [9.0],
            "close": [10.5],
            "volume": [100],
        }
    )
    monkeypatch.setattr(ohlcv, "_PSX_ACCESS_DENIED", False)
    monkeypatch.setattr(ohlcv, "_PSX_TEMPORARILY_UNAVAILABLE", False)
    monkeypatch.setitem(sys.modules, "psx", source)
    monkeypatch.setattr(ohlcv, "fetch_yahoo_ohlcv", lambda *_args, **_kwargs: yahoo_frame)

    first = ohlcv.fetch_ohlcv("AAA", start=date(2026, 1, 1), end=date(2026, 1, 3))
    second = ohlcv.fetch_ohlcv("BBB", start=date(2026, 1, 1), end=date(2026, 1, 3))

    assert len(first) == len(second) == 1
    assert requested_symbols == ["AAA"]
    assert ohlcv.psx_requests_paused()


def test_full_scrape_uses_alternate_source_for_remaining_symbols_after_rate_limit(
    tmp_path, monkeypatch
):
    symbols = ["AAA", "BBB"]
    session_date = date(2026, 1, 2)
    state = {"denied": False, "fetched": []}

    def fetch(symbol, start, end):
        state["fetched"].append(symbol)
        if symbol == "AAA":
            state["denied"] = True
        return pd.DataFrame(
            {
                "date": pd.to_datetime([session_date]),
                "open": [10.0],
                "high": [11.0],
                "low": [9.0],
                "close": [10.5],
                "volume": [100],
            }
        )

    monkeypatch.setattr(run_scrape, "get_active_symbols", lambda *_args: [{"symbol": s} for s in symbols])
    monkeypatch.setattr(run_scrape, "reset_psx_access_denied", lambda: state.update(denied=False))
    monkeypatch.setattr(run_scrape, "psx_access_denied", lambda: state["denied"])
    monkeypatch.setattr(run_scrape, "psx_requests_paused", lambda: state["denied"])
    monkeypatch.setattr(run_scrape, "fetch_ohlcv", fetch)
    monkeypatch.setattr(run_scrape, "_save_fetch_log", lambda *_args: None)
    monkeypatch.setattr(run_scrape.time, "sleep", lambda *_args: None)

    result = run_scrape._run_scrape(
        mode="full",
        start=session_date,
        end=session_date,
        output_dir=tmp_path,
    )

    assert state["fetched"] == symbols
    assert result["ok"] == 2
    assert result["rate_limited"] is True
    assert (tmp_path / "AAA.parquet").is_file()
    assert (tmp_path / "BBB.parquet").is_file()


def test_direct_ohlcv_fallback_parses_psx_history(monkeypatch):
    source_frame = pd.DataFrame(
        {
            "DATE": ["Jan 02, 2026", "Jan 01, 2026"],
            "OPEN": ["11.00", "10.00"],
            "HIGH": ["12.00", "11.00"],
            "LOW": ["10.00", "9.00"],
            "CLOSE": ["11.50", "10.50"],
            "VOLUME": ["2,000", "1,000"],
        }
    )
    monkeypatch.setattr(ohlcv, "_fetch_month", lambda *_args: source_frame.copy())
    monkeypatch.setattr(ohlcv.time, "sleep", lambda *_args: None)

    result = ohlcv._fetch_symbol_direct(
        "TESTPSX",
        start=date(2026, 1, 1),
        end=date(2026, 1, 2),
        request_interval_seconds=0,
    )

    assert list(result.columns) == ["date", "open", "high", "low", "close", "volume"]
    assert list(result["date"].dt.strftime("%Y-%m-%d")) == ["2026-01-01", "2026-01-02"]
    assert list(result["close"]) == [10.5, 11.5]
    assert list(result["volume"]) == [1000.0, 2000.0]


def test_incremental_scrape_refreshes_existing_latest_session(tmp_path, monkeypatch):
    symbol = "TESTCLOSE"
    session_date = date(2026, 10, 2)
    existing = pd.DataFrame(
        {
            "date": pd.to_datetime([session_date - timedelta(days=1), session_date]),
            "open": [9.0, 10.0],
            "high": [11.0, 12.0],
            "low": [8.0, 9.0],
            "close": [10.0, 11.0],
            "volume": [100, 200],
        }
    )
    existing.to_parquet(tmp_path / f"{symbol}.parquet", index=False)
    fresh = pd.DataFrame(
        {
            "date": pd.to_datetime([session_date]),
            "open": [10.5],
            "high": [12.5],
            "low": [10.0],
            "close": [12.0],
            "volume": [500],
        }
    )
    requested = {}

    def fetch(requested_symbol, start, end):
        requested.update(symbol=requested_symbol, start=start, end=end)
        return fresh.copy()

    monkeypatch.setattr(run_scrape, "fetch_ohlcv", fetch)

    result = run_scrape._scrape_symbol(
        symbol=symbol,
        start=session_date - timedelta(days=365),
        end=session_date,
        output_dir=tmp_path,
        incremental=True,
        delay=0,
    )

    updated = pd.read_parquet(tmp_path / f"{symbol}.parquet")
    assert result["status"] == "ok"
    assert requested["start"] == session_date
    assert len(updated) == 2
    assert updated.iloc[-1]["close"] == 12.0


def test_incremental_scrape_limits_first_fetch_for_new_symbol(tmp_path, monkeypatch):
    session_date = date(2026, 10, 2)
    requested = {}
    monkeypatch.setattr(
        run_scrape,
        "fetch_ohlcv",
        lambda symbol, start, end: requested.update(
            symbol=symbol, start=start, end=end
        )
        or pd.DataFrame(
            {
                "date": pd.to_datetime([session_date]),
                "open": [10.0],
                "high": [11.0],
                "low": [9.0],
                "close": [10.5],
                "volume": [100],
            }
        ),
    )

    result = run_scrape._scrape_symbol(
        symbol="NEWQUOTE",
        start=session_date - timedelta(days=5 * 365),
        end=session_date,
        output_dir=tmp_path,
        incremental=True,
        delay=0,
        initial_lookback_days=365,
    )

    assert result["status"] == "ok"
    assert requested["start"] == session_date - timedelta(days=365)


def test_refresh_symbol_universe_includes_registered_quotes_and_files(
    tmp_path, monkeypatch
):
    class FakeResult:
        def all(self):
            return ["HBL", "UBL", "TEST_SYM_01"]

    class FakeSession:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        def scalars(self, _statement):
            return FakeResult()

    (tmp_path / "LUCK.parquet").touch()
    (tmp_path / "all_symbols.parquet").touch()
    monkeypatch.setattr(after_close, "get_sync_session_factory", lambda: FakeSession)
    monkeypatch.setattr(
        after_close,
        "cache_get_sync",
        lambda key: (
            [{"symbol": "OGDC"}, {"symbol": "HBL"}]
            if key == "market:quotes"
            else [{"symbol": "GCWL"}]
        ),
    )
    monkeypatch.setattr(
        after_close,
        "get_active_symbols",
        lambda: [{"symbol": "KSE100ONLY"}],
    )

    assert after_close.get_refresh_symbols(tmp_path) == [
        "GCWL",
        "HBL",
        "KSE100ONLY",
        "LUCK",
        "OGDC",
        "UBL",
    ]


def test_materialize_database_history_writes_missing_symbol_files(
    tmp_path, monkeypatch
):
    rows = [
        SimpleNamespace(
            symbol="GCWL",
            date=date(2026, 10, 6),
            open=12.0,
            high=13.0,
            low=11.0,
            close=12.5,
            volume=1000,
        )
    ]

    class FakeSession:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        def execute(self, _statement):
            return SimpleNamespace(all=lambda: rows)

    monkeypatch.setattr(after_close, "get_sync_session_factory", lambda: FakeSession)

    materialized = after_close._materialize_database_history(tmp_path, ["GCWL"])

    assert materialized == 1
    frame = pd.read_parquet(tmp_path / "GCWL.parquet")
    assert frame.to_dict(orient="records") == [
        {
            "date": pd.Timestamp("2026-10-06"),
            "open": 12.0,
            "high": 13.0,
            "low": 11.0,
            "close": 12.5,
            "volume": 1000,
        }
    ]


def test_after_close_runner_refreshes_full_universe_and_rebuilds_all_symbols(
    tmp_path, monkeypatch
):
    symbols = [f"TEST{index:02d}" for index in range(11)]
    session_date = date(2026, 10, 2)
    for symbol in symbols:
        pd.DataFrame(
            {
                "date": pd.to_datetime([session_date - timedelta(days=1), session_date]),
                "open": [9.0, 10.0],
                "high": [11.0, 12.0],
                "low": [8.0, 9.0],
                "close": [10.0, 11.0],
                "volume": [100, 200],
            }
        ).to_parquet(tmp_path / f"{symbol}.parquet", index=False)

    redis_quotes = [
        {
            "symbol": sym,
            "open": 10.5,
            "high": 12.5,
            "low": 10.0,
            "current": 12.0,
            "volume": 500,
        }
        for sym in symbols
    ]

    monkeypatch.setattr(after_close, "get_refresh_symbols", lambda _out_dir: symbols)
    monkeypatch.setattr(after_close, "_materialize_database_history", lambda *_args: 0)
    monkeypatch.setattr(after_close, "cache_get_sync", lambda key: redis_quotes if "market:quotes" in key else None)
    monkeypatch.setattr(after_close, "_save_fetch_log", lambda *_args: None)

    result = after_close.run_after_close_scrape(
        output_dir=tmp_path,
        batch_size=10,
        pause_seconds=0,
        end_date=session_date,
    )

    combined = pd.read_parquet(tmp_path / "all_symbols.parquet")
    assert result["ok"] == len(symbols)
    assert len(combined["symbol"].unique()) == len(symbols)
    assert set(combined.loc[combined["date"].dt.date == session_date, "close"]) == {12.0}


def test_after_close_runner_stores_null_instead_of_fabricating_missing_ohlc_and_preserves_ranged_bars(
    tmp_path, monkeypatch
):
    session_date = date(2026, 12, 1)
    # Existing bar for SYM1 already has a real intraday range; SYM2 has no file yet
    pd.DataFrame(
        {
            "date": pd.to_datetime([session_date]),
            "open": [110.0],
            "high": [115.0],
            "low": [109.0],
            "close": [112.0],
            "volume": [5000],
        }
    ).to_parquet(tmp_path / "SYM1.parquet", index=False)

    redis_quotes = [
        {"symbol": "SYM1", "open": None, "high": None, "low": None, "current": 112.0, "volume": 5000},
        {"symbol": "SYM2", "open": None, "high": None, "low": None, "current": 50.0, "volume": 1000},
    ]

    monkeypatch.setattr(after_close, "get_refresh_symbols", lambda _out_dir: ["SYM1", "SYM2"])
    monkeypatch.setattr(after_close, "_materialize_database_history", lambda *_args: 0)
    monkeypatch.setattr(after_close, "cache_get_sync", lambda key: redis_quotes if "market:quotes" in key else None)
    monkeypatch.setattr(after_close, "_save_fetch_log", lambda *_args: None)
    monkeypatch.setattr(after_close, "_sync_prices_to_database", lambda *_args: 0)
    monkeypatch.setattr(after_close, "_enrich_missing_ohlc", lambda *_args, **_kwargs: None)
    monkeypatch.setattr(after_close, "_backfill_recent_from_yahoo", lambda _sym, df, *_args, **_kwargs: df)

    after_close.run_after_close_scrape(
        output_dir=tmp_path,
        batch_size=10,
        pause_seconds=0,
        end_date=session_date,
    )

    sym1 = pd.read_parquet(tmp_path / "SYM1.parquet")
    assert float(sym1.iloc[-1]["open"]) == 110.0
    assert float(sym1.iloc[-1]["high"]) == 115.0
    assert float(sym1.iloc[-1]["low"]) == 109.0

    sym2 = pd.read_parquet(tmp_path / "SYM2.parquet")
    assert float(sym2.iloc[-1]["close"]) == 50.0
    assert pd.isna(sym2.iloc[-1]["open"])
    assert pd.isna(sym2.iloc[-1]["high"])
    assert pd.isna(sym2.iloc[-1]["low"])


def test_after_close_runner_catches_up_recent_rangeless_bars_from_yahoo(tmp_path, monkeypatch):
    d1 = date(2026, 12, 1)
    d2 = date(2026, 12, 3)
    pd.DataFrame(
        {
            "date": pd.to_datetime([d1]),
            "open": [float("nan")],
            "high": [float("nan")],
            "low": [float("nan")],
            "close": [112.18],
            "volume": [696863],
        }
    ).to_parquet(tmp_path / "SYS.parquet", index=False)

    yf_df = pd.DataFrame(
        {
            "date": pd.to_datetime([d1]),
            "open": [111.9],
            "high": [112.75],
            "low": [111.9],
            "close": [112.18],
            "volume": [696863],
        }
    )

    monkeypatch.setattr(after_close, "get_refresh_symbols", lambda _out_dir: ["SYS"])
    monkeypatch.setattr(after_close, "_materialize_database_history", lambda *_args: 0)
    monkeypatch.setattr(after_close, "cache_get_sync", lambda key: [{"symbol": "SYS", "current": 112.18, "volume": 696863}] if "market:quotes" in key else None)
    monkeypatch.setattr(after_close, "_save_fetch_log", lambda *_args: None)
    monkeypatch.setattr(after_close, "_sync_prices_to_database", lambda *_args: 0)
    monkeypatch.setattr(after_close, "_enrich_missing_ohlc", lambda *_args, **_kwargs: None)
    monkeypatch.setattr("app.data.scraper.ohlcv.fetch_yahoo_ohlcv", lambda *_args, **_kwargs: yf_df)

    after_close.run_after_close_scrape(output_dir=tmp_path, batch_size=10, pause_seconds=0, end_date=d2)

    sys_df = pd.read_parquet(tmp_path / "SYS.parquet")
    row_d1 = sys_df[sys_df["date"].dt.date == d1].iloc[0]
    assert float(row_d1["open"]) == 111.9
    assert float(row_d1["high"]) == 112.75
    assert float(row_d1["low"]) == 111.9
