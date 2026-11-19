# Project Overview

## Project Name

**Basarat** — Smart PSX Investment Intelligence Platform

## Project Purpose

Basarat is a comprehensive investment intelligence platform focused on the **Pakistan Stock Exchange (PSX)**. It provides retail and institutional investors with real-time market data, AI-driven stock price forecasting, sentiment analysis, portfolio management, risk analytics, and a social trading community — delivered across a responsive **Web Financial Terminal (React 19)** and a native **Android Mobile Application (Kotlin)** connected to an enterprise **FastAPI backend**.

## Problem Being Solved

Pakistani retail investors face several challenges:

1. **Limited access to intelligent analytics** — most PSX tools offer only basic price data without AI-driven insights
2. **No unified platform** combining market data, forecasting, sentiment analysis, portfolio management, and community discussion
3. **Lack of Shariah-compliant investment screening** for Islamic investors
4. **No AI-powered investment assistant** tailored to the PSX ecosystem
5. **Fragmented information sources** requiring investors to use multiple tools

Basarat consolidates these capabilities into a single platform.

## Target Users

| User Type | Description |
|-----------|-------------|
| **Retail Investors** | Individual PSX investors seeking data-driven insights |
| **Islamic Investors** | Users requiring Shariah-compliant stock screening |
| **Active Traders** | Users monitoring live market data and price alerts |
| **Community Members** | Users sharing stock analysis and market discussion |
| **Web Users** | Desktop & tablet investors using the React 19 financial terminal |
| **Mobile Users** | Android smartphone users utilizing the native Kotlin client |

## Core Value Proposition

- Real-time PSX market data via WebSockets and REST fallback
- ML-based directional stock forecasts (GRU + XGBoost ensemble)
- FinBERT NLP sentiment analysis on financial news
- Comprehensive portfolio management with P&L tracking
- Risk analytics (VaR, CVaR, Monte Carlo simulations)
- AI investment assistant powered by Groq LLM
- Shariah compliance screening (AAOIFI & KMI-30)
- Social trading community with moderation
- Automated alerts and push notifications

## Major System Capabilities

| # | Module | Description |
|---|--------|-------------|
| 1 | **Auth & Users** | JWT authentication, OAuth (Google/Apple), email OTP verification, password reset |
| 2 | **Market Data** | Live PSX quotes, indices, gainers/losers via scraping + Redis cache |
| 3 | **Stocks** | Individual stock quotes, company profiles, fundamentals, technicals |
| 4 | **Watchlists** | User stock watchlists with target prices and alerts |
| 5 | **Forecasting** | ML directional predictions (bullish/bearish/sideways) via GRU + XGBoost |
| 6 | **Recommendations** | Quantitative buy/hold/sell rankings |
| 7 | **Portfolio** | Holdings, transactions, P&L, sector allocation |
| 8 | **Risk** | VaR, CVaR, Sharpe ratio, beta, Monte Carlo, stress tests |
| 9 | **Sentiment** | FinBERT NLP analysis on PSX news and disclosures |
| 10 | **News & Events** | Financial news aggregation, corporate events calendar |
| 11 | **Alerts & Notifications** | Price alerts, risk breach alerts, push notifications (FCM) |
| 12 | **Shariah** | AAOIFI compliance screening, dividend purification |
| 13 | **Community** | Social trading feed, posts, comments, follows, moderation |
| 14 | **AI Assistant** | Groq LLM chatbot with market context and safety guardrails |
| 15 | **ETFs & IPOs** | ETF directory, IPO calendar and tracking |
| 16 | **WebSockets** | Live market quote streaming |

## Technology Stack Across Subsystems

| Layer | Subsystem | Technologies & Tools |
|---|---|---|
| **Web Frontend** | `frontend/` | React 19, Vite 8.3, Tailwind CSS 4, Lucide Icons, Fetch/WebSocket API |
| **Android Mobile** | `android/` | Kotlin, Clean Architecture + MVVM, ViewBinding, Jetpack Navigation, Retrofit 2, Coroutines / StateFlow |
| **Backend Services** | `backend/` | Python 3.11+, FastAPI (ASGI), Uvicorn, Celery 5.x, SQLAlchemy 2.0 (asyncpg / psycopg2) |
| **Persistence & Cache** | Infrastructure | Supabase PostgreSQL 16 (cloud), Redis 7 (in-memory cache, broker, pub/sub) |
| **Machine Learning** | Quantitative Core | Attention-BiGRU (TensorFlow 2.16), Multi-Horizon XGBoost, HuggingFace FinBERT NLP |
| **RAG AI Copilot** | Intelligence | Groq Cloud API (Llama 3.3 70B Versatile), contextual prompt engineering |
| **Ingress & Proxy** | Cloud Infrastructure | Caddy 2 (automated Let's Encrypt TLS termination, WebSocket proxying), Cloudflare |
| **DevOps & CI/CD** | Automation | GitHub Actions (CI automated pytest), Docker Compose, Oracle Cloud Infrastructure (OCI Ampere A1) |

## System Ecosystem & Unified Repository

The repository is structured as a unified monorepo housing all three client and server tiers:
1. **`frontend/`**: The web platform providing interactive stock charts, live market tape, Shariah purification calculators, portfolio risk heatmaps, and streaming AI assistant chats.
2. **`android/`**: The native mobile client engineered with Clean Architecture + MVVM, offline caching, and push notification handlers.
3. **`backend/`**: The asynchronous microservice engine hosting 25 domain routers, Celery scheduled workers, and machine-learning models.

## External Integrations

| Service | Purpose | Implementation Status |
|---------|---------|----------------------|
| **PSX Data Sources** | Market data scraping (pypsx-toolkit, psxdata, psx-data-reader) | Implemented |
| **Groq API** | LLM for AI investment assistant (Llama 3.3 70B) | Implemented |
| **HuggingFace Inference API** | FinBERT sentiment analysis | Implemented |
| **SendGrid / SMTP** | Transactional email (OTP, password reset, alerts) | Implemented |
| **Firebase FCM** | Android push notifications | Implemented |
| **Cloudinary** | Community post image uploads | Implemented |
| **Google OAuth** | Social authentication | Implemented |
| **Apple OAuth** | Social authentication | Implemented |
| **Supabase** | Cloud PostgreSQL 16 hosting | Implemented (production) |
| **Redis** | Redis cache & Celery broker | Implemented (production) |
| **GitHub Container Registry (GHCR)** | Docker image registry | Implemented |
| **Oracle Cloud Infrastructure (OCI)** | Production hosting (Ampere A1 ARM64 VM) | Implemented |

## Current Implementation Status

The platform is **fully implemented** and deployed to production on **Oracle Cloud Infrastructure (OCI)** at `https://api.basarat.live` (Swagger Docs: `https://api.basarat.live/docs`, Dynamic Architecture: `https://api.basarat.live/architecture`). All three application pillars (Web, Mobile, Backend) are synchronized with comprehensive automated test suites and live health monitoring.
