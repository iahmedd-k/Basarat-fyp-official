# Testing Strategy

Basarat uses an enterprise-grade, multi-tiered quality assurance strategy ensuring code correctness, strict schema validation, UI build integrity, and live deployment verification across the entire platform ecosystem (**Backend**, **Frontend**, and **Android Client**).

---

## 1. Full-Stack Quality Assurance Matrix

| Subsystem | Test Scope & Tools | Location | Metrics / Status |
| :--- | :--- | :--- | :---: |
| **Backend Unit Tests** | Core business logic, FinBERT NLP pipeline, Risk models, OHLCV parsing, Alert evaluation, Stock aliases | `backend/tests/unit/` | **359/359 Passed (100.0%)** |
| **Backend API Tests** | All 25 domain routers, error contracts, edge-case date range validations, Pydantic type constraints | `backend/tests/api/` | **276/276 Passed (100.0%)** |
| **Total Backend Tests** | Comprehensive automated pytest suite (unit + api integration) | `backend/tests/` | **635/635 Passed (100.0%)** |
| **Frontend Code Quality** | oxlint static analysis across React 19 JSX components | `frontend/` (`npm run lint`) | **0 Errors / Clean** |
| **Frontend Production Build** | Vite 8.3 production bundling, tree-shaking, CSS optimization | `frontend/` (`npm run build`) | **Passing (<1s build time)** |
| **Android JVM Unit Tests** | Domain models, ViewModel state transitions, use cases, DTO mappers | `android/` (`./gradlew testDebugUnitTest`) | **Passing (Plain JVM)** |
| **Live Production Gateway** | Live Swagger OpenAPI schema verification and probe validation | `https://api.basarat.live` | **46/46 Passed (100.0%)** |

---

## 2. Test Execution Commands

### Backend Automated Test Suite
```bash
# Run all 635 backend tests
python -m pytest -q

# Run fast unit tests only (359 tests)
python -m pytest tests/unit -q

# Run API integration tests only (276 tests)
python -m pytest tests/api -q
```

### Web Frontend Verification
```bash
cd frontend

# Run linter
npm run lint

# Build production bundle
npm run build
```

### Android Mobile Client Verification
```bash
cd android

# Run unit tests on plain JVM
./gradlew testDebugUnitTest       # Linux / macOS
gradlew.bat testDebugUnitTest     # Windows

# Assemble debug APK
./gradlew assembleDebug           # Linux / macOS
gradlew.bat assembleDebug         # Windows
```

### Unified Full-Stack Verification via Makefile
```bash
# Runs Python compilation check, unit tests, API tests, and frontend build
make verify
```

---

## 3. Backend Unit Test Suite Coverage Breakdown

| Unit Test Suite | Key Areas Tested |
| :--- | :--- |
| `test_authorization.py` | JWT token extraction, OAuth role checks, bearer parsing, invalid token handling |
| `test_security.py` | Bcrypt password hashing, JWT creation & decoding, token expiration, tampering checks |
| `test_schemas.py` | Pydantic v2 input validation, model sanitization, default transformations |
| `test_news_pipeline.py` | FinBERT NLP sentiment scoring, mock fallback on weights offline, batch normalization |
| `test_risk_service.py` | VaR, CVaR, zero-volatility safeguards, cold Redis quote fallback |
| `test_assistant_safety.py` | Prompt injection detection, regulatory advice guardrails, intent classification, output sanitization |
| `test_assistant_freshness.py` | Stale market data detection, hard-live request triggers, weekend calendar freshness |
| `test_market_service.py` | Market quote normalization, sector aggregation, top gainers/losers filtering |
| `test_stock_ohlcv.py` | 52-week OHLCV price parsing, duplicate date deduplication, technical indicator warmup |
| `test_stock_search.py` | Company name aliases, ticker search, fuzzy rank ordering |
| `test_alert_evaluation.py` | Price threshold triggers, cooldown timers, risk breach notifications, anti-flapping |
| `test_portfolio_calculation.py`| FIFO realized PnL, holdings calculation, cash balance tracking |
| `test_events_api.py` | Corporate events calendar, inverted date range protection (`from > to`) |
| `test_users_api.py` | Investment profile serialization, risk tolerance options, email change lifecycle |
| `test_exceptions.py` | AppError hierarchy, status code mapping, HTTP error responses |
| `test_recommendation_engine.py`| Multi-signal quantitative weighted scoring and target/stop boundary calculations |

---

## 4. Live Verification Audit Methodology

The live production deployment at `https://api.basarat.live` is continuously monitored for:
1. **HTTP Status Code**: Must return expected success code (`200 OK`, `201 Created`, or `204 No Content`).
2. **Response Time (Latency)**: Average API response latency stays under 160ms for cached routes.
3. **Unified Error Contract**: All failure cases consistently return `{"success": false, "error": {"code": ..., "message": ...}}`.
4. **Data Anomaly Verification**: Checks that numeric fields (prices, P/E, EPS, volumes, percentages) contain plausible positive/negative numbers rather than corrupted values.
5. **WebSocket Health**: Periodic handshake, bidirectional ping/pong, and dynamic ticker subscription checks against `wss://api.basarat.live/api/v1/ws/market`.
