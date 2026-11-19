# Basarat Documentation Suite

Welcome to the official technical documentation for **Basarat** — an enterprise-grade AI-powered Investment Intelligence and Quantitative Decision-Support Platform purpose-built for the **Pakistan Stock Exchange (PSX)**.

---

## 1. System Architecture at a Glance

```mermaid
flowchart TD
    subgraph ClientLayer ["Client Presentation Layer"]
        WEB["React 19 / Vite Financial Web Platform<br/>(Tailwind CSS 4 / TradingView / Responsive)"]
        ANDROID["Native Android Mobile App<br/>(Kotlin / Clean Architecture + MVVM / Material 3)"]
    end

    subgraph ServiceFleet ["Application & Gateway Tier (Oracle Cloud Infrastructure)"]
        CADDY["Caddy 2 Reverse Proxy<br/>- Automatic Let's Encrypt TLS<br/>- Cloudflare Integration<br/>- WebSocket Connection Proxying"]
        FASTAPI["FastAPI Async API Gateway (https://api.basarat.live)<br/>- 25 Domain Routers<br/>- Correlation ID (X-Request-ID) Tracing<br/>- SlowAPI IP & User Rate Limiting<br/>- RAG AI Copilot (Groq Llama 3.3 70B)"]
        CELERY_W["Celery Distributed Workers<br/>- Automated Post-Close Settlement Ingestion<br/>- Multi-Source Financial News Scrapers<br/>- FinBERT NLP Sentiment Scoring<br/>- Dynamic Alert Triggers & Notification Dispatch"]
        CELERY_B["Celery Beat Scheduler<br/>(Mon-Fri Cron Schedules & Intraday Heartbeat)"]
    end

    subgraph MLSubsystem ["AI / Machine Learning Quantitative Subsystems"]
        GRU_XGB["Hybrid ML Ensemble Predictor<br/>(Attention-BiGRU + XGBoost Multi-Horizon Classifiers)"]
        FINBERT["FinBERT Financial Sentiment Engine<br/>(Domain-Specific NLP for PSX Disclosures)"]
        QUANT["Quantitative Multi-Factor Recommendation Engine<br/>(Technical + Fundamental + ML Forecast + Sentiment)"]
    end

    subgraph PersistenceTier ["Data & In-Memory Infrastructure"]
        POSTGRES[("Supabase / PostgreSQL 16 Database<br/>SQLAlchemy Async ORM / asyncpg (44 Relations)")]
        REDIS[("Redis 7 In-Memory Store & Cache<br/>Pub/Sub Live Quotes, Rate Limiters, Celery Queues")]
    end

    WEB -->|HTTPS / WSS| CADDY
    ANDROID -->|HTTPS / WSS| CADDY
    CADDY -->|Reverse Proxy| FASTAPI
    FASTAPI --> GRU_XGB
    FASTAPI --> QUANT
    FASTAPI --> POSTGRES
    FASTAPI --> REDIS
    CELERY_B -->|Task Dispatch| REDIS
    REDIS -->|Task Consumption| CELERY_W
    CELERY_W --> GRU_XGB
    CELERY_W --> FINBERT
    CELERY_W --> POSTGRES
    CELERY_W --> REDIS
    REDIS -->|Live Quote Pub/Sub| FASTAPI
```

---

## 2. Platform Three-Pillar Architecture

The platform is engineered around three primary pillars:

1. **Web Frontend (`frontend/`)**: Modern financial single-page application built with **React 19**, **Vite 8.3**, and **Tailwind CSS 4**. Features real-time market overview, trading technical indicator overlays, Shariah compliance screening, portfolio analytics, and streaming conversational AI Copilot.
2. **Android Mobile Application (`android/`)**: Native mobile application built with **Kotlin**, **Clean Architecture + MVVM**, **ViewBinding**, and **Material 3**. Consumes REST/WebSocket APIs with Keystore hardware-backed token encryption, offline Room database caching, and Firebase Cloud Messaging (FCM).
3. **Backend Services & ML Engine (`backend/`)**: High-performance asynchronous microservice gateway built with **FastAPI**, **Celery**, **PostgreSQL 16**, and **Redis 7**. Hosts Attention-BiGRU, XGBoost, and FinBERT machine-learning inference pipelines.

---

## 3. Documentation Sitemap & Reading Paths

The documentation is organized into 9 numbered modules plus core engineering specifications:

| Section | Description | Key Documents |
|---|---|---|
| **[01-Project](./01-project/)** | Product scope, SDLC methodology, functional and non-functional requirements | **[Software Development Life Cycle (SDLC)](./01-project/software-development-life-cycle.md)**, [Project Overview](./01-project/project-overview.md), [Functional Requirements](./01-project/functional-requirements.md), [NFRs](./01-project/non-functional-requirements.md) |
| **[02-Architecture](./02-architecture/)** | High & low-level architecture, C4 diagrams, ER diagrams, ADRs | **[Software Design Document (SDD)](./02-architecture/software-design-document.md)**, [System Architecture (HLD)](./02-architecture/system-architecture.md), [API Architecture (LLD)](./02-architecture/api-architecture.md), [Database Design](./02-architecture/database-design.md), [ADR Decisions](./02-architecture/decisions/) |
| **[03-API](./03-api/)** | Complete endpoint catalog, authentication, error contracts, WebSocket protocol | [API Overview](./03-api/api-overview.md), [Authentication](./03-api/authentication.md), [Error Handling](./03-api/error-handling.md), [API Conventions](./03-api/api-conventions.md) |
| **[04-Development](./04-development/)** | Local environment setup, codebase layout, coding standards | [Project Structure](./04-development/project-structure.md), [Dev Setup](./04-development/development-setup.md), [Environment Variables](./04-development/environment-variables.md), [Coding Standards](./04-development/coding-standards.md) |
| **[05-Security](./05-security/)** | Security architecture, RBAC authorization, PII data protection | [Security Architecture](./05-security/security.md), [Authorization & RBAC](./05-security/authorization.md), [Data Protection](./05-security/data-protection.md) |
| **[06-Testing](./06-testing/)** | Pytest suites (635 tests), frontend build tests, Android JVM unit tests | [Testing Strategy](./06-testing/testing-strategy.md), [Test Plan](./06-testing/test-plan.md), [Test Cases](./06-testing/test-cases.md) |
| **[07-Deployment](./07-deployment/)** | Oracle Cloud Infrastructure (OCI), Docker Compose, Caddy TLS | [Deployment Guide](./07-deployment/deployment.md), [Infrastructure](./07-deployment/infrastructure.md), [Oracle Deployment](./07-deployment/oracle-deployment.md), [CI/CD](./07-deployment/ci-cd.md), [Configuration](./07-deployment/configuration.md) |
| **[08-Operations](./08-operations/)** | Observability, Prometheus/Grafana, health probes, logging, troubleshooting | [Monitoring & Health](./08-operations/monitoring.md), [Logging](./08-operations/logging.md), [Troubleshooting](./08-operations/troubleshooting.md), [Execution Runbook](./08-operations/execution-runbook.md) |
| **[09-AI-ML](./09-ai-ml/)** | Dedicated AI/ML lifecycle, feature engineering, models, results, Viva defense | [AI/ML Index](./09-ai-ml/README.md), [Dataset](./09-ai-ml/01-dataset.md), [Preprocessing](./09-ai-ml/02-data-preprocessing.md), [Feature Engineering](./09-ai-ml/03-feature-engineering.md), [ML Models](./09-ai-ml/04-ml-models.md), [Training](./09-ai-ml/05-model-training.md), [Evaluation & Results](./09-ai-ml/06-model-evaluation-results.md), [Viva Defense Guide](./09-ai-ml/viva-preparation-guide.md) |

---

### Recommended Reading Paths

- **FYP Evaluation Panel**: Start with **[SDLC Methodology](./01-project/software-development-life-cycle.md)** -> **[Software Design Document (SDD)](./02-architecture/software-design-document.md)** -> **[AI/ML Evaluation & Results](./09-ai-ml/06-model-evaluation-results.md)** -> **[Viva Defense Guide](./09-ai-ml/viva-preparation-guide.md)**.
- **Full-Stack & Frontend Developers**: Review **[Project Structure](./04-development/project-structure.md)** -> **[Development Setup](./04-development/development-setup.md)** -> **[Software Design Document (SDD)](./02-architecture/software-design-document.md)**.
- **Mobile Engineers (Android)**: Review **[Project Structure](./04-development/project-structure.md)** -> **[Development Setup](./04-development/development-setup.md)** -> **[API Overview](./03-api/api-overview.md)** -> **[Authentication](./03-api/authentication.md)**.
- **ML / AI Researchers**: Read **[AI/ML Index](./09-ai-ml/README.md)** -> **[Feature Engineering](./09-ai-ml/03-feature-engineering.md)** -> **[ML Models](./09-ai-ml/04-ml-models.md)** -> **[Evaluation & Results](./09-ai-ml/06-model-evaluation-results.md)**.
- **DevOps & Cloud Engineers**: Read **[Deployment Guide](./07-deployment/deployment.md)** -> **[Oracle Cloud Deployment](./07-deployment/oracle-deployment.md)** -> **[Monitoring & Observability](./08-operations/monitoring.md)**.
