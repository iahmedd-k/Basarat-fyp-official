# Monitoring

## Existing Monitoring

### Health Endpoints
- `GET /health` — Liveness probe: returns `{"status": "ok"}`
- `GET /health/ready` — Readiness probe: checks API, Database, Redis, Celery Worker, Celery Beat

### Docker Health Checks
- API container: Polls `/health` every 30s (start period 120s)
- Celery Worker: Pings Celery control every 30s
- Celery Beat: Checks Redis heartbeat key every 30s

### Celery Beat Heartbeat
- Task `beat_heartbeat` runs every 30 seconds
- Sets Redis key `health:celery_beat:last_seen` with 90s TTL
- Readiness probe checks this key to verify Beat is alive

### Model Monitoring
- `monitor_performance` task runs Mon–Fri at `06:00` PKT — tracks prediction accuracy
- `detect_drift` task runs Mon–Fri at `07:00` PKT — detects feature/prediction drift

### Recurring & Background Jobs (`backend/app/celery_app.py`)
See the full dedicated specification in [background-jobs-and-scraping.md](./background-jobs-and-scraping.md).
All Celery Beat schedules run in `timezone="Asia/Karachi"` (PKT):

| Beat Job Name | Schedule (PKT) | Task | Queue |
| :--- | :--- | :--- | :--- |
| `celery-beat-heartbeat` | Every 30s (`expires=25`) | `app.tasks.health.beat_heartbeat` | `health` |
| `daily-news-cleanup` | Daily `03:00` | `app.tasks.scrape_news.cleanup_old_news` (`retention_days=90`) | `default` |
| `refresh-market-constituents` | Fri `04:15` | `app.tasks.refresh_market_cache.refresh_market_cache` | `market-live` |
| `morning-market-intelligence-refresh` | Mon–Fri `05:30` | `app.tasks.daily_workflow.run_morning_market_intelligence` | `data-pipeline` |
| `daily-performance-monitoring` | Mon–Fri `06:00` | `app.tasks.model_monitoring.monitor_performance` | `default` |
| `daily-drift-detection` | Mon–Fri `07:00` | `app.tasks.model_monitoring.detect_drift` | `default` |
| `refresh-shariah-cache` | Mon–Fri `09:05` | `app.tasks.refresh_shariah_cache.refresh_shariah_cache` | `default` |
| `refresh-etf-ipo-catalogs` | Mon–Fri `09:10`, `16:10` | `app.tasks.refresh_etf_ipo.refresh_etf_ipo_catalogs` | `default` |
| `refresh-market-screener` | Mon–Fri `*/30` (`09:00–16:59`) | `app.tasks.refresh_market_cache.refresh_market_cache` | `market-live` |
| `refresh-market-session` | Mon–Fri `*` (every 1 min, self-gated) | `app.tasks.refresh_market_cache.refresh_market_session` | `market-live` |
| `evaluate-alert-rules` | Mon–Fri `*/5` (self-gated) | `app.tasks.alert_tasks.evaluate_alert_rules` | `default` |
| `news-ingestion-market-aware` | Mon–Fri `*/30` (self-gated) | `app.tasks.scrape_news.run` | `news` |
| `rescore-failed-sentiment` | Mon–Fri hourly (`:00`) | `app.tasks.sentiment_tasks.rescore_failed_sentiment` | `default` |
| `refresh-market-close-snapshot` | Mon–Fri `17:00` | `app.tasks.refresh_market_cache.refresh_market_cache` | `market-live` |
| `daily-workflow` | Mon–Fri `18:00` | `app.tasks.daily_workflow.run_daily_pipeline` | `data-pipeline` |
| `daily-fundamentals` | Mon–Fri `21:00` | `app.tasks.refresh_fundamentals.refresh_fundamentals` | `fundamentals` |

Additional routed queues configured in `task_routes`: `ml-training` (`app.tasks.weekly_retraining.*`), `news` (`app.tasks.news_tasks.*`), and `data-pipeline` (`precompute_all_portfolio_performance`, `check_all_portfolios_risk_breaches`).

### Data-refresh protection
- API stock reads use Redis-backed per-symbol single-flight locks. A cache miss
  must not cause every concurrent request to scrape PSX.
- Market session refresh uses a distributed lock that outlives the task hard
  timeout, preventing slow upstream responses from overlapping the next beat
  tick.
- Startup market warmup and daily pipeline dispatches are deduplicated across
  API replicas with Redis keys.
- Fundamentals and news ingestion run on dedicated Celery queues. They must
  not share capacity with the live market queue.
- Monitor these keys and signals in production:
  `lock:stock:*`, `jobs:market-cache:*`,
  `jobs:daily-workflow:*`, `news:ingestion:*`, queue depth, task age,
  upstream 403/429 counts, cache hit ratio, and snapshot age.

## Prometheus API Metrics

The API exposes Prometheus metrics at `GET /metrics` when
`PROMETHEUS_METRICS_ENABLED=true`. Metrics are disabled by default. The
authenticated mode uses HTTP Basic authentication with
`PROMETHEUS_METRICS_USERNAME` and `PROMETHEUS_METRICS_PASSWORD`.

> **Monitoring access:** Prometheus and Grafana bind to loopback on the Oracle
> VM; access them through an SSH tunnel rather than opening ports 9090 and
> 3000 to the internet. The deployment currently sets
> `PROMETHEUS_METRICS_PUBLIC=true`, so `/metrics` on API port 8000 is
> unauthenticated. Restrict API access or configure authenticated metrics
> scraping before using this setup with sensitive traffic.

The optional Compose overlay starts Prometheus and Grafana alongside the local
stack. Configure the three credentials in `backend/.env` (do not commit them),
then run from the repository root:

```bash
make monitoring-up
```

Prometheus scrapes the API every 15 seconds using the Compose service hostname
`app`. Include `app` in the API's `ALLOWED_HOSTS`; Prometheus does not allow
overriding the reserved `Host` header in its scrape configuration. Grafana is available at
`http://localhost:3000` (user `admin`, password from `GRAFANA_ADMIN_PASSWORD`)
with the provisioned **Basarat API Overview** dashboard. This overlay
binds Prometheus and Grafana to loopback; use the SSH tunnel instructions in
the Oracle deployment guide to access the cloud instance.

The dashboard reports API request rate by route and method, HTTP status
distribution, server-side 5xx rate, and p50/p95 request latency. Labels use
registered route templates rather than raw URLs, avoiding user IDs or query
values as high-cardinality metric labels. The endpoint also includes the
Prometheus client's standard Python process and runtime metrics. This does not
yet measure database query latency, Celery queue depth, container/host
resources, or business/ML accuracy. The same overlay is deployed to the Oracle
production VM by the Oracle GitHub Actions workflow using credentials stored
in its `oracle-production` environment; production access instructions are in
[Oracle deployment](../07-deployment/oracle-deployment.md).

Stop the local monitoring stack without deleting its persistent data:

```bash
make monitoring-down
```

## Additional Monitoring Gaps

| Capability | Status |
|-----------|--------|
| External uptime monitoring | Not identified |
| Alerting (PagerDuty, Slack) | Not implemented |
| Request tracing | Not implemented |
| Error tracking (Sentry) | Not implemented |
| Database monitoring | Supabase dashboard only |
| Resource utilization monitoring | Not implemented |

## Additional Monitoring Recommendations

The following capabilities remain recommendations, not current implementation:

1. **Sentry**: Error tracking with stack traces
2. **CloudWatch**: EC2 resource monitoring
3. **Uptime monitoring**: External health check service
