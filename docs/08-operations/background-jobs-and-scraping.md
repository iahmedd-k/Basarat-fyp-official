# Background Jobs, Scraping Architecture & Live Quote Refresh

This document is the single source of truth for Basarat's asynchronous scraping pipelines, live market refresh cadence, and Celery Beat recurring job schedules (`timezone="Asia/Karachi"` / PKT), aligned directly with [`backend/app/celery_app.py`](../../backend/app/celery_app.py) and [`backend/app/core/config.py`](../../backend/app/core/config.py).

---

## 1. Scraping Architecture & Safety Controls

- **Read-Only API Requests:** User-facing FastAPI endpoints **never** scrape PSX or external news sites on request. Celery workers own all upstream scrapes and write shared snapshots into **Redis** and **PostgreSQL**. API handlers serve only cached/persisted data.
- **Distributed Locking:**
  - `refresh_market_session` acquires Redis lock `jobs:market-cache:lock` with TTL `max(180, MARKET_SESSION_REFRESH_SECONDS + 150)` (210s by default) so slow upstream responses never overlap the next Beat tick.
  - Per-symbol reads use Redis single-flight locks (`lock:stock:*`) to prevent cache-miss stampedes.
- **Circuit Breaker:** HTTP `403`, `429`, or rate-limit responses open `jobs:market-cache:circuit_open` for `MARKET_CIRCUIT_BREAKER_SECONDS` (**900 seconds / 15 minutes**), pausing upstream market scrapes while serving cached data.
- **Queue Isolation:** Heavy batch jobs run on dedicated queues (`news`, `fundamentals`, `data-pipeline`, `ml-training`, `health`) so they never block `market-live`.

---

## 2. Live Quote Refresh Cadence

| Setting / Component | Value | Purpose |
| :--- | :--- | :--- |
| **`refresh-market-session` (Beat)** | Every **60s** (`minute="*"`, Mon–Fri, `expires=50`) | Scrapes live PSX session quotes once during open hours (`09:15–15:30` PKT) with small jitter |
| **`MARKET_SESSION_REFRESH_SECONDS`** | `60` seconds | Target live snapshot refresh interval |
| **`MARKET_QUOTES_TTL_SECONDS`** | `90` seconds | Redis quote snapshot TTL (`60s` refresh + `30s` buffer) |
| **`CACHE_L1_TTL_SECONDS`** | `5.0` seconds | Process-local L1 cache TTL in API workers |
| **`MARKET_REST_POLL_SECONDS`** | `15` seconds | Mobile/Web REST polling interval (cache-only) |
| **`MARKET_LIVE_PUBSUB_CHANNEL`** | `market:quotes:live` | Redis Pub/Sub channel pushing updates to WebSocket clients |

---

## 3. Three Upstream Scraping Pipelines

1. **PSX Market & Price Data (`market-live` queue)**
   - **Tasks:** `app.tasks.refresh_market_cache.refresh_market_session`, `app.tasks.refresh_market_cache.refresh_market_cache`, `app.tasks.refresh_etf_ipo.refresh_etf_ipo_catalogs`
   - **Data:** Intraday quotes, market screener, closing snapshots, KMI-30/KSE-100 constituents, and ETF/IPO catalogs from PSX (`dps.psx.com.pk`) stored in Redis and PostgreSQL (`stock_prices`).
2. **Financial News & Disclosures (`news` queue)**
   - **Tasks:** `app.tasks.scrape_news.run`, `app.tasks.scrape_news.cleanup_old_news`, `app.tasks.sentiment_tasks.rescore_failed_sentiment`
   - **Data:** Dawn Business, Business Recorder, Profit Pakistan, and PSX Company Disclosures → SHA-256 deduplication → PSX ticker NER → **local fine-tuned PSX FinBERT** (`finbert_local`, with Hugging Face API and lexical heuristic fallbacks).
3. **Company Fundamentals (`fundamentals` queue)**
   - **Task:** `app.tasks.refresh_fundamentals.refresh_fundamentals`
   - **Data:** Company profile, balance sheet, financials, and valuation ratios stored in `stock_fundamentals` (used by recommendation scoring and full-coverage Shariah screening).

---

## 4. Recurring Celery Beat Schedule (`Asia/Karachi` / PKT)

### A. Continuous & Intraday Jobs

| Beat Job Name | Schedule (PKT) | Task | Queue | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `celery-beat-heartbeat` | Every **30s** (`expires=25`) | `app.tasks.health.beat_heartbeat` | `health` | Writes `health:celery_beat:last_seen` (90s TTL) for `/health/ready` |
| `refresh-market-session` | Every **1 min** (Mon–Fri, `expires=50`) | `app.tasks.refresh_market_cache.refresh_market_session` | `market-live` | Self-gated to `09:15–15:30` PKT; updates Redis + WS live bus |
| `evaluate-alert-rules` | Every **5 min** (Mon–Fri, `expires=240`) | `app.tasks.alert_tasks.evaluate_alert_rules` | `default` | Self-gated; evaluates user price/target alert rules |
| `news-ingestion-market-aware` | Every **30 min** (Mon–Fri, `expires=1700`) | `app.tasks.scrape_news.run` | `news` | Self-gated: 30m in market hours (`09:30–15:30`), 60m post-market (`15:30–17:00`), skipped after `17:00` |
| `refresh-market-screener` | Every **30 min** (`09:00–16:59`, Mon–Fri) | `app.tasks.refresh_market_cache.refresh_market_cache` | `market-live` | Refreshes shared PSX screener snapshot in Redis |
| `rescore-failed-sentiment` | **Hourly** at `:00` (Mon–Fri) | `app.tasks.sentiment_tasks.rescore_failed_sentiment` | `default` | Retries articles that fell back or failed sentiment scoring |

### B. Daily & Weekly Scheduled Jobs (Chronological PKT)

| Time (PKT) | Days | Beat Job Name | Task | Queue | Purpose |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`03:00`** | Daily | `daily-news-cleanup` | `app.tasks.scrape_news.cleanup_old_news` | `default` | Prunes news articles older than 90 days (`retention_days=90`) |
| **`04:15`** | Fri | `refresh-market-constituents` | `app.tasks.refresh_market_cache.refresh_market_cache` | `market-live` | Weekly refresh of index constituents & reference metadata |
| **`05:30`** | Mon–Fri | `morning-market-intelligence-refresh` | `app.tasks.daily_workflow.run_morning_market_intelligence` | `data-pipeline` | Refreshes persisted forecasts & publishes morning Redis snapshots |
| **`06:00`** | Mon–Fri | `daily-performance-monitoring` | `app.tasks.model_monitoring.monitor_performance` | `default` | Tracks realized prediction accuracy |
| **`07:00`** | Mon–Fri | `daily-drift-detection` | `app.tasks.model_monitoring.detect_drift` | `default` | Detects feature and prediction distribution drift |
| **`09:05`** | Mon–Fri | `refresh-shariah-cache` | `app.tasks.refresh_shariah_cache.refresh_shariah_cache` | `default` | Pre-warms KMI-30 & Shariah screening cache before open |
| **`09:10` & `16:10`** | Mon–Fri | `refresh-etf-ipo-catalogs` | `app.tasks.refresh_etf_ipo.refresh_etf_ipo_catalogs` | `default` | Pre-market & post-market ETF/IPO catalog refresh |
| **`17:00`** | Mon–Fri | `refresh-market-close-snapshot` | `app.tasks.refresh_market_cache.refresh_market_cache` | `market-live` | Saves final closing quote snapshot after PSX close |
| **`18:00`** | Mon–Fri | `daily-workflow` | `app.tasks.daily_workflow.run_daily_pipeline` | `data-pipeline` | Full EOD chain: `market_data → technical_indicators → features → GRU/XGBoost predictions → evaluate_pending → sentiment → recommendations` |
| **`21:00`** | Mon–Fri | `daily-fundamentals` | `app.tasks.refresh_fundamentals.refresh_fundamentals` | `fundamentals` | Final job of the day; refreshes `stock_fundamentals` after EOD, portfolio, and risk jobs complete |

---

## 5. Additional Routed Queues & Maintenance Jobs

- **Routed Celery Queues (`task_routes`):**
  - `ml-training`: `app.tasks.weekly_retraining.*` (weekly retraining & evaluation pipeline)
  - `data-pipeline`: `app.tasks.portfolio_tasks.precompute_all_portfolio_performance`, `app.tasks.risk_tasks.check_all_portfolios_risk_breaches` (triggered as downstream EOD stages)
- **Standalone Maintenance Script:**
  - [`backend/app/jobs/cleanup_reset_tokens.py`](../../backend/app/jobs/cleanup_reset_tokens.py) — deletes expired or used password-reset tokens from the database.
