# Development Setup

This guide details the complete local development environment setup for the entire **Basarat Platform**, covering the **Backend Services**, the **Web Frontend (React 19)**, and the **Android Native Client**.

---

## 1. Prerequisites Matrix

| Subsystem | Tool | Minimum Version | Purpose |
|---|---|---|---|
| **Global / CLI** | Git | 2.40+ | Version control & submodules |
| **Global / CLI** | Make | 3.81+ (or PowerShell) | Project CLI workflow automation |
| **Backend** | Python | 3.11.9+ / 3.12+ | Asynchronous backend API & ML engines |
| **Backend** | Docker & Compose | Latest | Local PostgreSQL 16 & Redis 7 instances |
| **Backend** | PostgreSQL | 16.0+ | Relational persistence & timeseries data |
| **Backend** | Redis | 7.0+ | In-memory cache, Celery broker, pub/sub |
| **Web Frontend** | Node.js | 20.x+ LTS | Frontend JavaScript runtime |
| **Web Frontend** | npm | 10.x+ | Frontend dependency package management |
| **Android Client** | Android Studio | Koala / Ladybug | IDE for Android mobile development |
| **Android Client** | JDK | 17 (OpenJDK / Corretto) | Android Gradle build toolchain |
| **Android Client** | Android SDK | API 35 (Target), API 24 (Min) | Android platform compilation |

---

## 2. Repository Architecture Overview

```text
Basarat-fyp-official/
├── backend/          # FastAPI REST/WebSocket server, Celery workers, ML models
├── frontend/         # React 19, Vite, Tailwind CSS financial terminal
├── android/          # Native Kotlin Android application (Clean Architecture + MVVM)
├── data/             # Market raw OHLCV datasets and feature parquets
├── docs/             # Technical documentation suite
└── Makefile          # Unified project orchestration commands
```

---

## 3. Web Frontend Setup (`frontend/`)

The web frontend is a modern single-page investment platform built with **React 19**, **Vite 8.3**, and **Tailwind CSS 4**.

### Step 1: Install Dependencies
```bash
cd frontend
npm install
```

### Step 2: Configure Environment Variables
Create a `.env` file in `frontend/` (based on `.env.example`):
```env
VITE_API_BASE_URL=http://localhost:8000
VITE_WS_BASE_URL=ws://localhost:8000
```
For production testing against Oracle Cloud:
```env
VITE_API_BASE_URL=https://api.basarat.live
VITE_WS_BASE_URL=wss://api.basarat.live
```

### Step 3: Start Vite Dev Server
```bash
npm run dev
```
The terminal will start on `http://localhost:5173` with instant Hot Module Replacement (HMR).

### Step 4: Verification & Linting
```bash
# Run oxlint across components
npm run lint

# Compile production bundle
npm run build
```

---

## 4. Android Client Setup (`android/`)

The mobile client is a native Android application built with **Kotlin**, **Clean Architecture + MVVM**, **Jetpack Navigation**, and **Material 3 (XML ViewBinding)**.

### Step 1: Open in Android Studio
1. Launch **Android Studio** (Koala or Ladybug).
2. Select **Open** and choose the `android/` directory: `Basarat-fyp-official/android`.
3. Allow Gradle to perform the initial project sync and download required dependencies.

### Step 2: Configure JDK & SDK
- Ensure **Gradle JDK** is set to **JDK 17** under `Settings > Build, Execution, Deployment > Build Tools > Gradle`.
- Ensure **Android SDK Platform 35** and **Build-Tools 35.0.0** are installed via SDK Manager.

### Step 3: Run Unit Tests (JVM Plain)
All unit tests in `domain/` and `presentation/` run on plain JVM without requiring an emulator:
```bash
cd android
./gradlew testDebugUnitTest       # Linux / macOS
gradlew.bat testDebugUnitTest     # Windows
```

### Step 4: Build Debug APK
```bash
cd android
./gradlew assembleDebug           # Linux / macOS
gradlew.bat assembleDebug         # Windows
```
The compiled APK will be generated at `android/app/build/outputs/apk/debug/app-debug.apk`.

---

## 5. Backend Services Setup (`backend/`)

### Option A: Quickstart with Docker Compose (Recommended)

1. **Navigate to backend and configure environment:**
   ```bash
   cd backend
   cp .env.example .env
   ```
   Edit `.env` and set required local values (`SECRET_KEY`, `POSTGRES_PASSWORD`).

2. **Start all services:**
   ```bash
   docker compose up --build -d
   ```
   This spins up:
   - FastAPI API Gateway: `http://localhost:8000`
   - PostgreSQL 16: `localhost:5432`
   - Redis 7: `localhost:6379`
   - Celery Worker & Beat scheduler

3. **Run database migrations:**
   ```bash
   docker compose exec app alembic upgrade head
   ```

4. **Verify Gateway Health:**
   - Swagger UI: `http://localhost:8000/docs`
   - Health Probe: `http://localhost:8000/health`

---

### Option B: Local Development (without Docker)

1. **Create and activate Python virtual environment:**
   ```bash
   cd backend
   python -m venv .venv
   
   # Windows (PowerShell)
   .venv\Scripts\Activate.ps1
   
   # Linux / macOS
   source .venv/bin/activate
   ```

2. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

3. **Start local PostgreSQL and Redis containers:**
   ```bash
   docker run -d --name pg -p 5432:5432 -e POSTGRES_USER=basarat -e POSTGRES_PASSWORD=basarat_local_pass -e POSTGRES_DB=basarat postgres:16-alpine
   docker run -d --name redis -p 6379:6379 redis:7-alpine
   ```

4. **Run database migrations:**
   ```bash
   alembic upgrade head
   ```

5. **Start FastAPI application:**
   ```bash
   uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
   ```

6. **Start Celery background worker (separate terminal):**
   ```bash
   celery -A app.celery_app worker --loglevel=info -Q health,default,market-live,news,fundamentals,ml-training,data-pipeline
   ```

7. **Start Celery Beat scheduler (separate terminal):**
   ```bash
   celery -A app.celery_app beat --loglevel=info
   ```

---

## 6. Testing & Quality Assurance

### Backend Pytest Suite
```bash
# Run all 635 automated tests
python -m pytest

# Run fast unit tests (359 tests)
python -m pytest tests/unit -q

# Run API integration tests (276 tests)
python -m pytest tests/api -q
```

### Full Pre-Commit Verification via Makefile
From the repository root:
```bash
# Runs Python compilation check, unit tests, API tests, and frontend build
make verify
```

---

## 7. Demo Accounts & Seed Data

For testing authenticated routes, portfolios, alerts, and mobile features, use the pre-configured credentials:

| Account | Email | Password | Role & Permissions | Pre-Seeded Fixtures |
|---|---|---|---|---|
| **Admin** | `admin@basarat.pk` | `TestPassword12345!` | System Administrator | Full admin router access & report moderation |
| **Demo User** | `demo@basarat.pk` | `TestPassword12345!` | Active Investor (Verified) | 5-sector portfolio (`SYS`, `OGDC`, `HUBC`, `ENGRO`, `MEBL`), 7 watchlists |
| **Trader 2** | `trader2@basarat.pk` | `TestPassword12345!` | Community Trader (Verified) | Community posts, comments, and following relationships |

To seed or re-seed local databases:
```bash
cd backend
python -m scripts.seed.seed_demo_users
```
