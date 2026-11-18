# Basarat — AI-Powered Investment Intelligence Platform

[![Python Version](https://img.shields.io/badge/python-3.11%2B-blue.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110%2B-009688.svg?logo=fastapi)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/React-19-61DAFB.svg?logo=react)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8.3-646CFF.svg?logo=vite)](https://vitejs.dev/)
[![Android](https://img.shields.io/badge/Android-Kotlin%20%2F%20XML%20Material%203-3DDC84.svg?logo=android)](https://developer.android.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16.0-4169E1.svg?logo=postgresql)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-7.0-DC382D.svg?logo=redis)](https://redis.io/)
[![Celery](https://img.shields.io/badge/Celery-Distributed%20Workers-37814A.svg?logo=celery)](https://docs.celeryq.dev/)
[![ML Engine](https://img.shields.io/badge/AI%2FML-BiGRU%20%2B%20XGBoost%20v3-FF6F00.svg)](docs/09-ai-ml/README.md)
[![Test Suite](https://img.shields.io/badge/tests-635%20passed%20(100%25)-brightgreen.svg)](docs/06-testing/testing-strategy.md)
[![License](https://img.shields.io/badge/license-Proprietary%20%2F%20Academic-lightgrey.svg)]()

> **Basarat** is a full-stack, enterprise-grade AI financial intelligence and quantitative recommendation platform purpose-built for the **Pakistan Stock Exchange (PSX)**. It unifies real-time PSX market feeds, hybrid machine learning directional forecasting, FinBERT financial sentiment analysis, mathematical portfolio risk analytics (VaR/CVaR/Monte Carlo), Shariah compliance screening (KMI-30 rules), and a contextual RAG AI Copilot into a unified ecosystem spanning a **FastAPI backend**, a **React 19 web application**, and a **native Android mobile client**.

---

## 🌐 Live Production Endpoints

| Resource | URL Link | Description |
|---|---|---|
| **Production API Gateway** | [https://api.basarat.live](https://api.basarat.live) | Production REST & WebSocket gateway on Oracle Cloud Infrastructure |
| **Interactive Swagger API Docs** | [https://api.basarat.live/docs](https://api.basarat.live/docs) | Interactive OpenAPI 3.1 specification for all 25 domain routers |
| **Interactive Architecture Topology**| [https://api.basarat.live/architecture](https://api.basarat.live/architecture) | Dynamic browser-rendered platform architecture map |
| **Alternative ReDoc Specification** | [https://api.basarat.live/redoc](https://api.basarat.live/redoc) | Clean formatted API reference manual |
| **Production Health Endpoint** | [https://api.basarat.live/health](https://api.basarat.live/health) | Live service heartbeat and readiness probe |

---

## 1. System Architecture

```mermaid
flowchart TD
    subgraph ClientLayer ["Client Layer"]
        WEB["React 19 / Vite Web Platform<br/>(Tailwind CSS / Lucide / Responsive)"]
        ANDROID["Android Mobile App<br/>(Kotlin / Clean Architecture + MVVM / Material 3)"]
    end

    subgraph ServiceFleet ["Application Service Tier (Oracle Cloud Infrastructure)"]
        CADDY["Caddy 2 Reverse Proxy<br/>- Automatic Let's Encrypt TLS<br/>- Cloudflare Integration<br/>- WebSocket Connection Proxying"]
        FASTAPI["FastAPI Async API Gateway & Server<br/>- 25 Domain Routers & Auth Middleware<br/>- SlowAPI IP/User Rate Limiting<br/>- Correlation ID (X-Request-ID) Tracing<br/>- RAG AI Copilot (Groq Llama 3.3 70B)"]
        CELERY_W["Celery Distributed Workers<br/>- Post-Market Data Ingestion Pipeline<br/>- Multi-Source News Scraper & FinBERT Sentiment<br/>- Dynamic Alert Trigger Engine"]
        CELERY_B["Celery Beat Scheduler<br/>(Mon-Fri Cron Schedules & Heartbeat)"]
    end

    subgraph MLSubsystem ["AI / ML Quantitative Subsystem"]
        GRU_XGB["Hybrid ML Ensemble Predictor<br/>(Attention-BiGRU + XGBoost Multi-Horizon)"]
        FINBERT["FinBERT Financial Sentiment Engine<br/>(Positive / Negative / Neutral Scoring)"]
        QUANT["Multi-Factor Recommendation Engine<br/>(Technical + Fundamental + Forecast + Sentiment)"]
    end

    subgraph PersistenceTier ["Data & Cache Infrastructure"]
        POSTGRES[("PostgreSQL 16 Database<br/>Timeseries OHLCV, Portfolios, Users")]
        REDIS[("Redis 7 In-Memory Store<br/>Pub/Sub Quotes, Rate Limits, Celery Broker")]
    end

    WEB -->|HTTPS / WSS| CADDY
    ANDROID -->|HTTPS / WSS| CADDY
    CADDY -->|Reverse Proxy| FASTAPI
    FASTAPI --> GRU_XGB
    FASTAPI --> QUANT
    FASTAPI --> POSTGRES
    FASTAPI --> REDIS
    CELERY_B -->|Schedule Tasks| REDIS
    REDIS -->|Task Dispatch| CELERY_W
    CELERY_W --> GRU_XGB
    CELERY_W --> FINBERT
    CELERY_W --> POSTGRES
    CELERY_W --> REDIS
    REDIS -.->|Live Price Pub/Sub| FASTAPI
```

---

## 2. Core Application Pillars

The Basarat project is composed of three synchronized, production-ready modules:

### 🖥️ 1. Web Frontend (`frontend/`)
A responsive single-page financial terminal built with **React 19**, **Vite**, and **Tailwind CSS**:
- **PSX Live Terminal**: Real-time market pulse, gainer/loser boards, sector heatmaps, and historical price charts.
- **Stock Analysis Hub**: In-depth equity profiles, valuation metrics (P/E, P/B, EPS, ROE), and technical indicators (RSI, MACD, Bollinger Bands, ATR).
- **Shariah Screening Explorer**: SECP / KMI-30 compliance audits, non-compliant income purification calculator, and debt-to-asset ratios.
- **Portfolio & Risk Analytics**: Historical and Monte Carlo VaR simulations, stress-test matrices, and asset allocation pie charts.
- **AI Investment Copilot**: Conversational assistant interface powered by Groq Llama 3.3 70B with streaming responses and stock citation links.
- **Strict Brand Design**: Emerald palette (`#059669`, `#10b981`, `#34d399`), 3-pill brand mark, WCAG AA dark/light mode, zero raw emojis.

### ⚙️ 2. Backend Services (`backend/`)
An asynchronous microservice engine powered by **FastAPI**, **Celery**, **PostgreSQL 16**, and **Redis 7**:
- **25 Domain Routers**: Authentication, quotes, portfolios, alerts, watchlists, news, sentiment, Shariah, recommendations, and health metrics.
- **ML Predictive Subsystem**: Hybrid Attention-BiGRU sequential model and multi-horizon XGBoost classifiers (5-Day, 10-Day, 20-Day).
- **Automated Ingestion Workers**: Scheduled Celery jobs fetching daily PSX settlement closes at 18:00 PKT and scraping Pakistani financial news.
- **Automated Testing Suite**: 635 automated pytest tests (**359 unit + 276 API**) with a 100% passing record.
- **Single Alembic Migration Graph**: Strictly maintained migration head for zero-downtime database upgrades.

### 📱 3. Android Mobile Application (`android/`)
A native mobile application built with **Kotlin**, **Clean Architecture + MVVM**, and **Material 3 (ViewBinding)**:
- **Native Material 3 UI**: Clean Android experience optimized for performance on diverse device profiles.
- **Real-Time Market Feeds**: Live price streaming via WebSocket protocol and asynchronous REST integration.
- **Mobile Portfolio & Alerts**: Instant mobile push notifications for target prices, portfolio drawdowns, and market breaks.
- **Offline Caching**: Room local database caching for seamless navigation during network drops.

---

## 3. AI / ML Predictive Engine Performance

Our production models are trained on **151,484 daily PSX rows (2020-03-12 to 2026-10-02)** across 100 liquid symbols using strict temporal walk-forward splits to eliminate lookahead bias:

| Horizon | Primary Production Model | Out-of-Sample Accuracy | Actionable Win Rate (Confidence &ge; 0.55) | Actionable Win Rate (Confidence &ge; 0.60) | Spearman Rank IC |
|---|---|:---:|:---:|:---:|:---:|
| **5-Day (1-Week)** | **Hybrid Attention-BiGRU + XGBoost** | **55.30%** | **59.70%** | **65.38%** | **+0.093 (p &lt; 0.001)** |
| **10-Day (2-Week)** | **XGBoost 10D Classifier** | **54.85%** | **58.20%** | **64.71%** | **+0.088 (p &lt; 0.001)** |
| **20-Day (1-Month)** | **XGBoost 20D Classifier** | **54.33%** | **57.56%** | **65.22%** | **+0.080 (p &lt; 0.001)** |

> Complete training methodologies, feature engineering definitions (29+ alpha signals), ablation studies, and viva defense guides are documented in **[docs/09-ai-ml/](docs/09-ai-ml/README.md)**.

---

## 4. Documentation Suite

The repository contains an exhaustive technical documentation suite located in the **[docs/](docs/README.md)** directory:

| Module | Title | Key Documents |
|---|---|---|
| **01-Project** | **[Project & SDLC](docs/01-project/)** | [SDLC Methodology](docs/01-project/software-development-life-cycle.md), [Project Overview](docs/01-project/project-overview.md), [SRS Requirements](docs/01-project/functional-requirements.md) |
| **02-Architecture** | **[Architecture & SDD](docs/02-architecture/)** | [Software Design Document (SDD)](docs/02-architecture/software-design-document.md), [HLD System Arch](docs/02-architecture/system-architecture.md), [Database ERD](docs/02-architecture/database-design.md) |
| **03-API** | **[API Specifications](docs/03-api/)** | [Endpoint Catalog](docs/03-api/api-overview.md), [Authentication](docs/03-api/authentication.md), [Error Contracts](docs/03-api/error-handling.md) |
| **04-Development** | **[Development Guides](docs/04-development/)** | [Project Structure](docs/04-development/project-structure.md), [Local Setup](docs/04-development/development-setup.md), [Coding Standards](docs/04-development/coding-standards.md) |
| **05-Security** | **[Security & Governance](docs/05-security/)** | [Security Architecture](docs/05-security/security.md), [RBAC Authorization](docs/05-security/authorization.md), [Data Protection](docs/05-security/data-protection.md) |
| **06-Testing** | **[Quality Assurance](docs/06-testing/)** | [Testing Strategy](docs/06-testing/testing-strategy.md), [Master Test Plan](docs/06-testing/test-plan.md), [Test Cases Catalog](docs/06-testing/test-cases.md) |
| **07-Deployment** | **[DevOps & Deployment](docs/07-deployment/)** | [Deployment Guide](docs/07-deployment/deployment.md), [Oracle Cloud Deployment](docs/07-deployment/oracle-deployment.md), [CI/CD Pipelines](docs/07-deployment/ci-cd.md) |
| **08-Operations** | **[Operations & Runbooks](docs/08-operations/)** | [Monitoring & Health](docs/08-operations/monitoring.md), [Troubleshooting Guide](docs/08-operations/troubleshooting.md), [Execution Runbook](docs/08-operations/execution-runbook.md) |
| **09-AI-ML** | **[AI/ML Deep Dives](docs/09-ai-ml/)** | [AI/ML Index](docs/09-ai-ml/README.md), [Feature Engineering](docs/09-ai-ml/03-feature-engineering.md), [Viva Defense Guide](docs/09-ai-ml/viva-preparation-guide.md) |

---

## 5. Repository Structure

```text
Basarat-fyp-official/
├── .agents/                            # Central agent operating rules (AGENTS.md)
├── .github/workflows/                  # Automated CI/CD pipelines (backend-ci, deploy-oracle, deploy-ec2)
│
├── backend/                            # FastAPI Production Backend Service
│   ├── alembic/                        # Database migration versions (Single head: w3x4y5z6a8)
│   ├── app/                            # Application Core
│   │   ├── api/v1/                     # 25 Domain Routers (auth, stocks, portfolio, etc.)
│   │   ├── core/                       # App settings, DB sessions, security, logging
│   │   ├── db/                         # Base models and database initializers
│   │   ├── middleware/                 # Rate limiting, Request-ID, error handlers
│   │   ├── ml/                         # ML feature pipelines, inference engines, trainers
│   │   ├── models/                     # SQLAlchemy async ORM entity definitions
│   │   ├── schemas/                    # Pydantic v2 data validation schemas
│   │   ├── services/                   # Business logic (recommendations, risk, Shariah, quant)
│   │   └── tasks/                      # Celery background tasks & beat schedules
│   ├── caddy/                          # Production Caddy reverse proxy configuration
│   ├── data/                           # Canonical datasets & feature parquets
│   ├── deploy/                         # Production systemd and deployment configurations
│   ├── models/                         # Model Artifacts Store (GRU .keras + XGB .ubj)
│   ├── monitoring/                     # Prometheus and Grafana dashboards
│   ├── scripts/                        # Production operations, seeders, and data pipelines
│   │   ├── seed/                       # Database seeders (demo users, admin, fundamentals)
│   │   ├── data/                       # Data synchronization and backfill utilities
│   │   ├── ml/                         # Production model retraining pipelines
│   │   └── deploy/                     # Remote deploy automation
│   ├── tests/                          # 635 Passing Automated Pytest Suite
│   │   ├── unit/                       # Unit tests (359 tests)
│   │   ├── api/                        # API endpoint tests (276 tests)
│   │   ├── integration/                # Database and Redis integration tests
│   │   ├── e2e/                        # End-to-end user workflows
│   │   ├── security/                   # Auth, JWT, and rate limit tests
│   │   └── performance/                # Query and latency tests
│   ├── docker-compose.yml              # Local development stack
│   ├── docker-compose.oracle.yml       # Production Oracle ARM64 container stack
│   └── requirements.txt                # Python runtime dependencies
│
├── frontend/                           # React 19 + Vite Web Application
│   ├── public/                         # Public assets and 3-pill SVG favicon
│   ├── src/                            # React application source
│   │   ├── api/                        # Modular API client wrappers
│   │   ├── components/                 # Reusable UI components, modals, and views
│   │   ├── utils/                      # Formatting and utility functions
│   │   ├── App.jsx                     # Root application router and views
│   │   └── main.jsx                    # Application entry point
│   ├── package.json                    # Node dependencies and scripts
│   ├── vite.config.js                  # Vite bundler configuration
│   └── vercel.json                     # Vercel deployment configuration
│
├── android/                            # Native Android Application
│   ├── app/                            # Android application module (Kotlin)
│   │   ├── src/main/java/              # MVI viewmodels, repositories, network DTOs
│   │   └── src/main/res/               # Layouts, themes, drawables, vector assets
│   ├── build.gradle.kts                # Gradle build scripts
│   └── settings.gradle.kts             # Gradle project configuration
│
└── docs/                               # Master Technical Documentation Suite
```

---

## 6. Quick Start & Local Setup

### Prerequisites
- **Python 3.11+**
- **Node.js 20+ & npm**
- **Docker & Docker Compose**
- **Android Studio** (for Android client development)

---

### 1. Backend Setup

```bash
cd Basarat-fyp-official/backend

# Create and activate virtual environment
python -m venv .venv
source .venv/bin/activate       # On Windows: .venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt pytest pytest-asyncio aiosqlite "xgboost>=2.0,<4"

# Configure environment variables
cp .env.example .env

# Run database migrations
python -m alembic upgrade head

# Seed pre-configured demo and evaluator accounts
python -m scripts.seed.seed_demo_users

# Start API server with live reload
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

---

### 2. Frontend Web Setup

```bash
cd Basarat-fyp-official/frontend

# Install dependencies
npm install

# Start development server
npm run dev
```
The web application will be live at `http://localhost:5173`. To create an optimized production build:
```bash
npm run build
```

---

### 3. Android Client Setup

1. Open `Basarat-fyp-official/android` in **Android Studio**.
2. Sync the project with Gradle files.
3. Configure `BASE_URL` in `gradle.properties` or build config to point to `http://10.0.2.2:8000` (Android Emulator loopback) or `https://api.basarat.live`.
4. Run the project on an emulator (API 34+) or physical Android device.

---

### 4. Running the Full Stack with Docker Compose

To launch all backend services (FastAPI, Celery Worker, Celery Beat, PostgreSQL 16, Redis 7) in containers:

```bash
cd Basarat-fyp-official/backend
docker compose up --build
```
The API will be available at `http://localhost:8000` with Swagger docs at `http://localhost:8000/docs`.

---

## 7. Testing & Quality Verification

Basarat enforces a strict quality gate. All **635 automated backend tests** pass with a 100% success rate:

```bash
cd Basarat-fyp-official/backend

# Run unit tests (359 tests)
python -m pytest tests/unit -v

# Run API endpoint tests (276 tests)
python -m pytest tests/api -v

# Run complete test suite (635 tests)
python -m pytest -q
```

```text
======================= 635 passed in 314.01s (0:05:14) =======================
```

Frontend linting and build validation:
```bash
cd Basarat-fyp-official/frontend
npm run lint                          # oxlint across all JSX components (0 errors)
npm run build                         # Vite production build (0 errors)
```

---

## 8. Cloud Fleet & Production Architecture

The production fleet runs containerized on **Oracle Cloud Infrastructure (OCI)** Ampere A1 ARM64 VM (`193.123.84.223`) secured behind **Caddy 2** and **Cloudflare**:

| Service Container | Technology | Status | Role |
|---|---|:---:|---|
| **`basarat-caddy-1`** | Caddy 2 | **Healthy** | Automatic TLS/HTTPS termination, reverse proxy, WebSocket bridge |
| **`basarat-app-1`** | FastAPI / Uvicorn | **Healthy** | Production REST API gateway, WebSocket hub, AI Copilot |
| **`basarat-celery-worker-1`** | Celery 5.7 | **Healthy** | Distributed task processing, scrapers, ML inference pipelines |
| **`basarat-celery-beat-1`** | Celery Beat | **Healthy** | Scheduled heartbeat, market sessions, and news ingestion cron |
| **`basarat-postgres-1`** | PostgreSQL 16 Alpine | **Healthy** | Relational timeseries persistence (single migration head) |
| **`basarat-redis-1`** | Redis 7 Alpine | **Healthy** | In-memory quote pub/sub, rate limit caches, Celery message broker |
| **`basarat-prometheus-1`** | Prometheus v3.5 | **Active** | System metrics and endpoint latency time-series monitoring |
| **`basarat-grafana-1`** | Grafana 12.1 | **Active** | Operations dashboards and real-time infrastructure alerts |

---

## 9. Academic Disclaimer & Attribution

> **Final Year Project (FYP)**: This platform was developed as an educational final-year project for BS Computer Science.
> 
> **Regulatory Disclaimer**: Basarat is an educational, analytical, and quantitative research demonstration tool. The forecasts, scores, and algorithmic recommendations generated by this platform do **not** constitute licensed financial, legal, or investment advice. Trading in equities on the Pakistan Stock Exchange involves financial risk.

---

## 10. Authors & Contributors

- **Basarat FYP Engineering Team**
- **Repository**: [iahmedd-k/Basarat-fyp-official](https://github.com/iahmedd-k/Basarat-fyp-official)
