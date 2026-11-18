# Agent Operating Instructions & Project Rules

This is the central instructions file for all AI agents working in this repository. Follow these guidelines whenever reading, editing, or running code in this project.

---

## 1. Project Overview & Directory Layout

Basarat is an educational market intelligence and Shariah screening platform for the Pakistan Stock Exchange (PSX).

```
├── backend/               # FastAPI async REST API & background workers
│   ├── alembic/           # Database migration versions
│   ├── app/               # Application code (api, core, db, ml, models, services, tasks)
│   ├── deploy/            # Deployment configuration and service definitions
│   └── tests/             # Pytest suites (unit, api, e2e, integration, performance, security)
├── frontend/              # React 19 + Vite web application with Tailwind CSS
│   ├── public/            # Static assets and favicon.svg (3-pill emerald brand mark)
│   └── src/               # React components, pages, api clients, and utilities
├── android/               # Native Android application (Kotlin, Jetpack Compose, Retrofit)
├── docs/                  # Technical documentation, API schemas, and deployment guides
└── .github/workflows/     # CI/CD pipelines (backend-ci.yml, deploy-oracle.yml, deploy-ec2.yml)
```

---

## 2. Common Development Commands

### Backend (Python / FastAPI)
Always use the local virtual environment (`d:\FYP\.venv` or active `.venv`):
```bash
# Start backend API with auto-reload (from backend/)
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# Run test suites
python -m pytest tests/unit -q        # Unit tests (359 tests)
python -m pytest tests/api -q         # API endpoint tests (276 tests)

# Database migrations & syntax verification
python -m alembic heads               # Verify exactly 1 migration head exists
python -m compileall -q app           # Verify Python compilation without errors
```

### Frontend (React 19 / Vite)
```bash
# From frontend/
npm run dev                           # Start local development server (port 5173)
npm run build                         # Production Vite bundle build
npm run lint                          # Linter (oxlint)
```

---

## 3. Engineering Guidelines for AI Agents

1. **Non-Advisory Mandate**:
   - Basarat is an educational final-year project (FYP), not a licensed financial advisor.
   - All AI signals, forecasts, and recommendations must include educational research disclaimers. Never present outputs as guaranteed financial returns.
2. **API & Contract Parity**:
   - Maintain API contract compatibility across `backend/`, `frontend/`, and `android/`.
   - Never break existing endpoint paths, parameter signatures, or response structures without migrating all affected clients.
   - Successful responses must match Pydantic schemas; errors must follow standard envelopes: `{"detail": "..."}`.
3. **Backend Standards**:
   - Write asynchronous Python (`async`/`await`) for all database queries and external HTTP requests.
   - Never block the asyncio event loop with synchronous sleeps or long CPU tasks; offload them to Celery or worker threads.
   - Always use parameterized SQLAlchemy queries. Never interpolate raw strings into SQL.
   - Handle upstream PSX portal intermittency defensively with exponential backoffs and graceful stale-cache fallbacks.
   - The Alembic migration graph must always resolve to exactly one head.
4. **Frontend Standards**:
   - Strictly adhere to the React Rules of Hooks: never call hooks conditionally or after early returns.
   - Preserve the official 3-pill brand mark (`emerald-500/70`, `emerald-600`, `emerald-400` rounded capsules).
   - Use clean SVG icons; do not use raw unicode emojis in enterprise data tables or metric cards.
   - Maintain WCAG AA contrast across both light and dark themes.
5. **Security & Secrets**:
   - Never commit credentials, `.env` files, `.pem` keys, or tokens.
   - Use `.env.example` as the canonical reference for environment variable requirements.

---

## 4. Mandatory Quality Gates

Before declaring any task, bug fix, or feature complete, verify that:
1. `python -m pytest tests/unit -q` passes 100%.
2. `python -m compileall -q app` exits with 0 errors.
3. `python -m alembic heads` shows exactly 1 head.
4. `npm run build` inside `frontend/` succeeds cleanly.

