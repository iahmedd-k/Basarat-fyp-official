# Repository & Project Structure

The Basarat repository is organized into distinct, modular functional layers separating the **Web Frontend (React 19)**, the **Native Android Mobile Application (Kotlin)**, the **FastAPI Asynchronous Gateway & ML Engine**, datasets, documentation, and automated orchestration workflows.

---

## 1. High-Level Repository Tree

```text
Basarat-fyp-official/
├── .agents/                        # AI Agent Engineering Rules & Operating Instructions
│   └── AGENTS.md                   # Single source of truth for AI agents
│
├── .github/
│   └── workflows/
│       ├── backend-ci.yml          # Automated CI pipeline running 635 pytest suites
│       └── deploy-ec2.yml          # Production deployment workflow
│
├── docs/                           # Master Technical Documentation Suite
│   ├── README.md                   # Documentation index & architecture sitemap
│   ├── 01-project/                 # SDLC methodology, project scope & functional requirements
│   ├── 02-architecture/            # Software Design Document (SDD), HLD, LLD & ADRs
│   ├── 03-api/                     # OpenAPI specifications, authentication & mobile contracts
│   ├── 04-development/             # Setup guides, project structure & coding standards
│   ├── 05-security/                # Security architecture, RBAC & data protection
│   ├── 06-testing/                 # Master test plan, test cases & QA strategies
│   ├── 07-deployment/              # Docker, Oracle Cloud Infrastructure (OCI) & Caddy
│   ├── 08-operations/              # Observability, Prometheus/Grafana, logging & runbooks
│   └── 09-ai-ml/                   # Complete AI/ML lifecycle, feature engineering & Viva guide
│
├── frontend/                       # Modern Financial Web Platform (React 19 / Vite / Tailwind)
│   ├── public/                     # Static assets, SVG brand marks, favicon
│   ├── src/
│   │   ├── api/                    # REST API clients & WebSocket managers
│   │   ├── components/             # Reusable UI widgets, trading charts, modals & views
│   │   ├── utils/                  # Currency, percentage, and date formatters
│   │   ├── App.jsx                 # Main single-page application & routing state
│   │   ├── main.jsx                # React root mount entrypoint
│   │   └── index.css               # Tailwind CSS 4 theme tokens & custom components
│   ├── package.json                # Frontend dependencies & npm scripts
│   └── vite.config.js              # Vite bundler configuration
│
├── android/                        # Native Android Mobile Client (Kotlin / Material 3)
│   ├── app/
│   │   ├── src/main/
│   │   │   ├── java/pk/basarat/
│   │   │   │   ├── data/           # Remote API sources, Retrofit interfaces, DTO mappers
│   │   │   │   ├── domain/         # Pure Kotlin business models, use cases & repositories
│   │   │   │   └── presentation/   # MVVM ViewModels, Activities, Fragments & ViewBinding
│   │   │   ├── res/                # XML UI layouts, Material 3 drawables, navigation graph
│   │   │   └── AndroidManifest.xml # Permissions, network security config, services
│   │   └── build.gradle.kts        # Android application build configuration
│   ├── gradlew                     # Gradle wrapper script (POSIX)
│   ├── gradlew.bat                 # Gradle wrapper script (Windows)
│   └── settings.gradle.kts         # Gradle project settings
│
├── backend/                        # Backend Application & Machine Learning Root
│   ├── app/
│   │   ├── api/v1/                 # 25 Domain Routers (Auth, Stocks, Forecast, WS, etc.)
│   │   ├── core/                   # Security, Redis pooling, Rate limiting, Celery scheduler
│   │   ├── db/                     # SQLAlchemy Async Session & Declarative Base
│   │   ├── models/                 # SQLAlchemy 2.0 ORM Entity Models (44 relations)
│   │   ├── schemas/                # Pydantic v2 Request / Response Schemas
│   │   ├── services/               # Domain Business Logic & Real-time Services
│   │   ├── tasks/                  # Celery Background Workers & Daily Schedulers
│   │   ├── ml/                     # ML Inference Serving & Feature Engineering (v3)
│   │   ├── main.py                 # FastAPI Application Initialization & Lifespan
│   │   └── celery_app.py           # Celery Worker Configuration & Beat Schedules
│   ├── data/                       # Ingestion state, macro indicators & sentiment stores
│   ├── models/production/v3/       # Production Attention-BiGRU weights & XGBoost artifacts
│   ├── scripts/                    # Database seeding, migration checks & sync utilities
│   ├── tests/                      # Automated Pytest Suite (359 unit + 276 API = 635 tests)
│   ├── Dockerfile                  # Multi-stage production container definition
│   ├── docker-compose.yml          # Local container compose definition
│   └── requirements.txt            # Python dependencies
│
├── data/                           # Global Persistent Timeseries Assets
│   ├── raw/ohlcv/                  # Historical raw PSX equity OHLCVs (500+ symbols)
│   └── features/                   # Pre-calculated features_daily.parquet (2020-2026)
│
└── Makefile                        # Unified Platform CLI Automation
```

---

## 2. Pillar 1: Web Frontend (`frontend/`)

- **Framework**: React 19 single-page application built with Vite 8.3 and Tailwind CSS 4.
- **Brand System**: Emerald palette (`#059669`, `#10b981`), 3-pill brand mark, WCAG AA dark/light mode, strictly zero raw emojis.
- **Key Modules**:
  - `LandingPage.jsx`: Real-time market pulse, gainers/losers ticker tape, and hero CTA.
  - `StockDetail.jsx`: Interactive price charts, technical indicator overlays (RSI, MACD, Bollinger Bands).
  - `StockFundamentals.jsx`: Sector-normalized valuation multiples (P/E, P/B, ROE, EPS, dividend yields).
  - `ShariahPage.jsx`: KMI-30 / SECP compliance criteria audit, purification debt calculator.
  - `PortfolioPage.jsx` & `RiskPage.jsx`: Holdings manager, Monte Carlo GBM simulations, and historical VaR.
  - `AssistantPage.jsx` & `FloatingCopilotButton.jsx`: RAG conversational investment assistant.
  - `LegalPages.jsx`: Terms of Service, Privacy Policy, and Financial Risk Disclaimers.

---

## 3. Pillar 2: Android Native Client (`android/`)

- **Architecture**: Clean Architecture with separation of concerns into Presentation, Domain, and Data tiers.
- **Pattern**: MVVM with unidirectional data flow powered by Kotlin Coroutines and `StateFlow`.
- **UI Engine**: Material 3 XML ViewBinding with Single-Activity Architecture (`NavHostFragment`).
- **Key Subpackages**:
  - `data/remote/`: Retrofit 2 interfaces, OkHttp 3 interceptors (JWT injection and header redaction).
  - `data/local/`: Hardware-backed Keystore encrypted token storage (AES-256-GCM).
  - `domain/usecase/`: Pure Kotlin business logic validation (stock search, alert rule dispatch, portfolio math).
  - `presentation/ui/`: Stock overview, real-time WebSocket ticker streams, and push notification handlers.

---

## 4. Pillar 3: Backend & ML Engine (`backend/`)

- **API Gateway**: FastAPI async ASGI server providing 25 domain routers, OpenAPI 3.1 specifications, SlowAPI rate limiting, and correlation ID tracing.
- **Distributed Computing**: Celery workers processing asynchronous data ingestion, scheduled PSX price snapshots, FinBERT sentiment pipelines, and portfolio stress testing.
- **AI / ML Quantitative Core**:
  - **Attention-BiGRU**: Bidirectional Recurrent Neural Network with temporal attention for sequential price dynamics.
  - **Multi-Horizon XGBoost Classifiers**: Gradient-boosted decision trees generating calibrated class probabilities across 5D, 10D, and 20D forward horizons.
  - **FinBERT Engine**: Financial NLP sentiment scoring on Pakistani financial news and regulatory filings.
  - **Quantitative Recommendation Engine**: Multi-factor synthesis combining ML, Technicals, Fundamentals, and Sentiment into disciplined signals (BUY, HOLD, SELL).
