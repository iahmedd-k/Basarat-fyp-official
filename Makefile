PYTHON ?= python
NPM ?= npm
COMPOSE ?= docker compose
GRADLEW ?= $(if $(filter Windows_NT,$(OS)),gradlew.bat,./gradlew)

.PHONY: help install install-test run worker beat migrate migrate-heads seed compile \
        test test-unit test-api test-all verify lint clean \
        frontend-install frontend-dev frontend-build frontend-lint \
        android-build android-test android-clean \
        compose-up compose-down monitoring-up monitoring-down

help:
	@echo "=================================================================="
	@echo "                   Basarat Platform CLI Makefile                  "
	@echo "=================================================================="
	@echo ""
	@echo "Backend Development:"
	@echo "  make install          Install backend runtime dependencies"
	@echo "  make install-test     Install runtime and testing dependencies"
	@echo "  make run              Start FastAPI API server with live reload"
	@echo "  make worker           Start Celery background worker"
	@echo "  make beat             Start Celery Beat scheduler"
	@echo "  make migrate          Run Alembic database migrations"
	@echo "  make migrate-heads    Check Alembic migration heads (must be 1)"
	@echo "  make seed             Seed demo users and portfolios"
	@echo "  make compile          Verify Python compilation across app"
	@echo ""
	@echo "Testing & Quality Assurance:"
	@echo "  make test             Run backend unit tests (359 tests)"
	@echo "  make test-api         Run backend API tests (276 tests)"
	@echo "  make test-all         Run all 635 backend tests"
	@echo "  make lint             Run Python compilation check and frontend oxlint"
	@echo "  make verify           Run complete pre-commit suite (unit+api+frontend)"
	@echo "  make clean            Clean Python caches and temporary test artifacts"
	@echo ""
	@echo "Frontend Development (React 19 / Vite):"
	@echo "  make frontend-install Install frontend npm dependencies"
	@echo "  make frontend-dev     Start Vite dev server (port 5173)"
	@echo "  make frontend-build   Build production frontend bundle"
	@echo "  make frontend-lint    Run oxlint across frontend components"
	@echo ""
	@echo "Android Client (Kotlin / Clean Architecture):"
	@echo "  make android-build    Assemble Android debug APK via Gradle"
	@echo "  make android-test     Run Android JVM unit tests (testDebugUnitTest)"
	@echo "  make android-clean    Clean Android Gradle build cache"
	@echo ""
	@echo "Docker & Compose Stack:"
	@echo "  make compose-up       Start local Docker Compose services"
	@echo "  make compose-down     Stop local Docker Compose services"
	@echo "  make monitoring-up    Start stack with Prometheus and Grafana"
	@echo "  make monitoring-down  Stop stack and monitoring services"
	@echo "=================================================================="

# ── Backend Targets ──
install:
	cd backend && $(PYTHON) -m pip install -r requirements.txt

install-test:
	cd backend && $(PYTHON) -m pip install -r requirements.txt pytest pytest-asyncio aiosqlite "xgboost>=2.0,<4"

run:
	cd backend && $(PYTHON) -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

worker:
	cd backend && $(PYTHON) -m celery -A app.celery_app worker --loglevel=info -Q health,default,market-live,news,fundamentals,ml-training,data-pipeline

beat:
	cd backend && $(PYTHON) -m celery -A app.celery_app beat --loglevel=info

migrate:
	cd backend && $(PYTHON) -m alembic upgrade head

migrate-heads:
	cd backend && $(PYTHON) -m alembic heads

seed:
	cd backend && $(PYTHON) -m scripts.seed.seed_demo_users

compile:
	cd backend && $(PYTHON) -m compileall -q app

# ── Testing & Quality Assurance ──
test: test-unit

test-unit:
	cd backend && $(PYTHON) -m pytest tests/unit -q

test-api:
	cd backend && $(PYTHON) -m pytest tests/api -q

test-all:
	cd backend && $(PYTHON) -m pytest -q

lint: compile frontend-lint

verify: compile test-unit test-api frontend-build

clean:
	$(PYTHON) -c "import shutil, pathlib; [shutil.rmtree(p, ignore_errors=True) for p in pathlib.Path('.').rglob('__pycache__')]; [shutil.rmtree(p, ignore_errors=True) for p in pathlib.Path('.').rglob('.pytest_cache')]"

# ── Frontend Targets ──
frontend-install:
	cd frontend && $(NPM) install

frontend-dev:
	cd frontend && $(NPM) run dev

frontend-build:
	cd frontend && $(NPM) run build

frontend-lint:
	cd frontend && $(NPM) run lint

# ── Android Targets ──
android-build:
	cd android && $(GRADLEW) assembleDebug

android-test:
	cd android && $(GRADLEW) testDebugUnitTest

android-clean:
	cd android && $(GRADLEW) clean

# ── Docker & Compose Targets ──
compose-up:
	cd backend && $(COMPOSE) up --build

compose-down:
	cd backend && $(COMPOSE) down

monitoring-up:
	cd backend && $(COMPOSE) -f docker-compose.yml -f docker-compose.monitoring.yml up --build -d

monitoring-down:
	cd backend && $(COMPOSE) -f docker-compose.yml -f docker-compose.monitoring.yml down
