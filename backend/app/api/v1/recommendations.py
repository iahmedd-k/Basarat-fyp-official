"""Recommendation API — personalized stock recommendations with signal synthesis.

Returns clean, flat JSON optimized for frontend rendering.
"""

import logging
from datetime import date, datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, Query, Path as PathParam
from starlette.concurrency import run_in_threadpool
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.authorization import get_current_user
from app.core.exceptions import NotFoundError, ServiceUnavailableError
from app.core.redis import cache_get, cache_set, dataset_refresh_ready
from app.db.session import get_db
from app.models.user import User
from app.ml.serving.schemas import (
    EngineWeightsRequest,
    EngineWeightsResponse,
    RecommendationItem,
    RecommendationDetailResponse,
    RecommendationsListResponse,
    TargetStopResponse,
)

from app.services.market_service import SECTOR_CODE_TO_NAME

log = logging.getLogger(__name__)

router = APIRouter()


def _normalize_sector(sector: str | None) -> str:
    if not sector:
        return ""
    sec_str = str(sector).strip()
    return SECTOR_CODE_TO_NAME.get(sec_str, sec_str)


def _get_user_risk_profile(user: User) -> str:
    return getattr(user, "risk_tolerance", None) or "moderate"


def _get_user_weights(user: User, defaults: dict) -> dict[str, float]:
    saved = getattr(user, "recommendation_weights", None)
    if not isinstance(saved, dict):
        return defaults.copy()
    try:
        weights = {key: float(saved.get(key, 0.0)) for key in ("gru", "technical", "fundamental", "sentiment")}
        total = sum(weights.values())
        if any(value < 0 for value in weights.values()) or total <= 0:
            return defaults.copy()
        return {key: value / total for key, value in weights.items()}
    except (KeyError, TypeError, ValueError):
        return defaults.copy()


def _feature_revision() -> str:
    from app.services.recommendation_service import FEATURES_PATH

    try:
        return str(FEATURES_PATH.stat().st_mtime_ns)
    except OSError:
        return "missing"


def _personalize_snapshot_item(
    engine: Any,
    snapshot: list[dict] | None,
    symbol: str,
    risk_profile: str,
    weights: dict[str, float],
) -> dict | None:
    if not snapshot:
        return None
    source = next(
        (
            item for item in snapshot
            if str(item.get("symbol") or "").strip().upper() == symbol
        ),
        None,
    )
    if source is None:
        return None
    personalized = engine.personalize_snapshot([source], risk_profile, weights)
    return personalized[0] if personalized else None


def _summarize(r: dict) -> str:
    """Summarize the decision using only components that affected the composite."""
    signal = r.get("signal", "hold").upper()
    if r.get("signal_suppressed"):
        return f"Hold: {r.get('suppression_reason') or 'signal suppressed because market data is not fresh'}"
    reasoning = r.get("reasoning") or {}
    effective = r.get("effective_weights") or {}
    source_names = {
        "gru": "ML forecast", "ml": "ML forecast", "technical": "technicals",
        "fundamental": "fundamentals", "sentiment": "sentiment",
    }
    active = sorted(
        ((key, float(weight)) for key, weight in effective.items() if float(weight or 0) > 0),
        key=lambda entry: entry[1], reverse=True,
    )
    unavailable = []
    configured = r.get("weights") or {}
    for key in ("gru", "technical", "fundamental", "sentiment"):
        detail_key = "ml" if key == "gru" else key
        component = reasoning.get(detail_key) or {}
        if component.get("status") == "unavailable" and float(configured.get(key, configured.get(detail_key, 0)) or 0) > 0:
            unavailable.append(source_names[key])

    label = {"BUY": "Buy", "SELL": "Sell"}.get(signal, "Hold")
    if active:
        key, _ = active[0]
        source = source_names.get(key, source_names.get("gru" if key == "ml" else key, key))
        scores = r.get("signals") or {}
        score = scores.get(key, scores.get("gru" if key in {"ml", "gru"} else key))
        if score is None:
            score = r.get({"ml": "ml_signal", "gru": "ml_signal", "technical": "technical_signal", "fundamental": "fundamental_signal", "sentiment": "sentiment_signal"}.get(key, ""))
        if len(active) == 1:
            verb = "are" if key in {"technical", "fundamental"} else "is"
            detail = f"{source.capitalize()} {verb} the only available input"
        else:
            verb = "lead" if key in {"technical", "fundamental"} else "leads"
            detail = f"{source.capitalize()} {verb} the combined signals"
        if score is not None:
            detail += f" ({float(score):+.3f})"
    else:
        detail = "No signal components are available"

    summary = f"{label}: {detail}"
    if unavailable:
        summary += f"; {', '.join(unavailable)} unavailable"
    freshness = _market_data_freshness(r.get("data_as_of"))
    if freshness["data_freshness"] == "stale":
        summary += f"; model/indicator analysis is stale ({freshness['data_age_trading_days']} trading days old)"
    return summary


def _market_data_freshness(data_as_of: str | None, *, today: date | None = None) -> dict:
    """Report market-data age; weekends are excluded from the two-day freshness window."""
    if not data_as_of:
        return {"data_freshness": "unknown", "data_age_calendar_days": None, "data_age_trading_days": None}
    try:
        observed = date.fromisoformat(str(data_as_of)[:10])
        current = today or datetime.now(timezone.utc).date()
        calendar_days = (current - observed).days
        if calendar_days < 0:
            return {"data_freshness": "unknown", "data_age_calendar_days": None, "data_age_trading_days": None}
        trading_days = sum(
            1 for offset in range(1, calendar_days + 1)
            if (observed + timedelta(days=offset)).weekday() < 5
        )
        trading_days = min(trading_days, 5)
        return {
            "data_freshness": "fresh" if trading_days < 5 else "stale",
            "data_age_calendar_days": calendar_days,
            "data_age_trading_days": trading_days,
        }
    except (TypeError, ValueError):
        return {"data_freshness": "unknown", "data_age_calendar_days": None, "data_age_trading_days": None}


def _apply_freshness_guard(rec: dict, *, today: date | None = None) -> dict:
    """Retain computed ATR levels, targets, stops, and signals with accurate data freshness metadata."""
    result = dict(rec)
    data_as_of = result.get("data_as_of")
    freshness = _market_data_freshness(data_as_of, today=today)
    result.update(freshness)
    stale = (freshness["data_freshness"] == "stale") or (not data_as_of)
    original_signal = str(result.get("signal", "hold")).upper()
    result["signal_suppressed"] = False
    result["suppression_reason"] = None

    if not stale:
        return result

    result["confidence"] = 0.0
    result["expected_range"] = None
    result["target_price"] = None
    result["stop_loss"] = None

    if original_signal in {"BUY", "SELL"}:
        age = freshness.get("data_age_trading_days")
        age_text = f"{age} trading days old" if age is not None else "freshness is unknown"
        reason = f"{original_signal} suppressed because model/indicator inputs are {age_text}"
        result["signal"] = "hold"
        result["signal_suppressed"] = True
        result["suppression_reason"] = reason
        result["decision_reason"] = f"{reason}; trade direction is held."
    elif result.get("decision_reason"):
        result["decision_reason"] = str(result["decision_reason"])

    return result


def _component_payload(rec: dict) -> dict:
    reasoning = rec.get("reasoning") or {}
    configured = _canonical_weights(rec.get("weights"))
    effective = _canonical_weights(rec.get("effective_weights"))
    signals = _canonical_signals(rec.get("signals"))
    components = {}
    for name in ("ml", "technical", "fundamental", "sentiment"):
        source_reason = reasoning.get(name) or {}
        status = source_reason.get("status")
        if status not in {"available", "unavailable"}:
            status = "available" if effective.get(name, 0) > 0 else "unavailable"
        score_val = signals.get(name)
        if status == "unavailable":
            score_val = None
        avail_reason = source_reason.get("reason")
        components[name] = {
            "score": score_val,
            "status": status,
            "availability_reason": avail_reason,
            "configured_weight": configured[name],
            "effective_weight": effective[name],
            "details": {
                key: value for key, value in source_reason.items()
                if key not in {"status", "reason"}
            },
        }
    return components


def _market_data_payload(rec: dict) -> dict:
    quote_as_of = rec.get("quote_as_of")
    quote_is_stale = bool(rec.get("quote_is_stale"))
    price_as_of = rec.get("data_as_of")
    quote_freshness = _market_data_freshness(quote_as_of) if quote_as_of else {
        "data_freshness": "unknown", "data_age_calendar_days": 0, "data_age_trading_days": 0,
    }
    if quote_is_stale:
        quote_freshness["data_freshness"] = "stale"
    analysis_freshness = _market_data_freshness(rec.get("data_as_of"))
    curr_price = float(rec.get("current_price") or 0.0)
    as_of_time = None if quote_is_stale else (price_as_of or quote_as_of)
    return {
        "as_of": as_of_time,
        "quote_fetched_at": quote_as_of or datetime.now(timezone.utc).isoformat(),
        "freshness": quote_freshness["data_freshness"],
        "age_calendar_days": quote_freshness["data_age_calendar_days"] or 0,
        "age_trading_days": quote_freshness["data_age_trading_days"] or 0,
        "analysis_as_of": rec.get("data_as_of") or datetime.now(timezone.utc).isoformat(),
        "analysis_freshness": analysis_freshness["data_freshness"],
        "analysis_age_calendar_days": analysis_freshness["data_age_calendar_days"] or 0,
        "analysis_age_trading_days": analysis_freshness["data_age_trading_days"] or 0,
        "current_price": curr_price,
        "currency": "PKR",
    }


def _decision_payload(rec: dict) -> dict:
    supp_reason = rec.get("suppression_reason")
    if not supp_reason:
        supp_reason = "None (Active signal - no risk suppression applied)"
    return {
        "signal": str(rec.get("signal", "hold")).upper(),
        "composite_score": round(float(rec.get("composite_score", 0) or 0), 3),
        "confidence": round(float(rec.get("confidence", 0) or 0), 3),
        "confidence_type": "heuristic_signal_strength",
        "status": rec.get("status", "available"),
        "horizon": "5 trading days",
        "reason": _decision_reason(rec) or "Consensus algorithmic quantitative weighting.",
        "suppressed": bool(rec.get("signal_suppressed", False)),
        "suppression_reason": supp_reason,
    }


def _risk_payload(rec: dict) -> dict:
    curr_price = float(rec.get("current_price") or 0.0)
    atr = float(rec["atr_14"]) if rec.get("atr_14") is not None else 0.0
    tp = rec.get("target_price")
    sl = rec.get("stop_loss")
    exp_range = rec.get("expected_range")

    tp_val = float(tp) if tp is not None else None
    sl_val = float(sl) if sl is not None else None

    if not rec.get("signal_suppressed", False) and isinstance(exp_range, dict):
        if tp_val is None and exp_range.get("high") is not None:
            tp_val = float(exp_range["high"])
        if sl_val is None and exp_range.get("low") is not None:
            sl_val = float(exp_range["low"])

    if not exp_range:
        if tp_val is not None and sl_val is not None:
            exp_range = {"low": min(sl_val, tp_val), "high": max(sl_val, tp_val), "method": "atr_band"}
        else:
            exp_range = {"low": curr_price, "high": curr_price, "method": "default"}

    upside = float(rec["upside_pct"]) if rec.get("upside_pct") is not None else (round(((tp_val - curr_price) / curr_price * 100), 2) if (tp_val is not None and curr_price > 0) else 0.0)
    downside = float(rec["downside_pct"]) if rec.get("downside_pct") is not None else (round(((curr_price - sl_val) / curr_price * 100), 2) if (sl_val is not None and curr_price > 0) else 0.0)
    rrr = float(rec["risk_reward_ratio"]) if rec.get("risk_reward_ratio") is not None else (round(abs(upside / downside), 2) if (upside is not None and downside is not None and downside > 0) else 0.0)

    return {
        "target_price": tp_val,
        "stop_loss": sl_val,
        "expected_range": exp_range,
        "atr_14": atr,
        "upside_pct": upside,
        "downside_pct": downside,
        "risk_reward_ratio": rrr,
        "method": rec.get("target_stop_method") or "atr_band",
        "explanation": _target_stop_reason(rec) or "Standard ATR risk boundaries calculated",
    }


def _canonical_weights(weights: dict | None) -> dict[str, float]:
    weights = weights or {}
    return {
        "ml": float(weights.get("ml", weights.get("gru", 0.0))),
        "technical": float(weights.get("technical", 0.0)),
        "fundamental": float(weights.get("fundamental", 0.0)),
        "sentiment": float(weights.get("sentiment", 0.0)),
    }


def _canonical_signals(signals: dict | None) -> dict[str, float]:
    """Return the same named, numeric component scores on every recommendation route."""
    signals = signals or {}
    return {
        "ml": float(signals.get("ml", signals.get("gru", 0.0)) or 0.0),
        "technical": float(signals.get("technical", 0.0) or 0.0),
        "fundamental": float(signals.get("fundamental", 0.0) or 0.0),
        "sentiment": float(signals.get("sentiment", 0.0) or 0.0),
    }


def _target_stop_reason(rec: dict) -> str:
    if rec.get("target_stop_reason"):
        return rec["target_stop_reason"]
    if str(rec.get("signal", "hold")).lower() == "hold":
        if rec.get("expected_range"):
            return "HOLD has no directional target or stop; the expected range is an ATR volatility envelope."
        return "No directional target or stop is available for this HOLD recommendation."
    if rec.get("target_price") is not None or rec.get("stop_loss") is not None:
        return "Directional target and stop are ATR-based volatility levels, not price forecasts or execution guarantees."
    return "Directional ATR levels are unavailable for this data."


def _decision_reason(rec: dict) -> str:
    reason = rec.get("decision_reason")
    if reason:
        return reason
    if rec.get("status") in {"partial", "insufficient_data"}:
        return "Recommendation is based on partial or insufficient data; review component availability before acting."
    return "Decision reason is unavailable for this cached recommendation."


@router.get(
    "/recommendations",
    response_model=RecommendationsListResponse,
    summary="Get stock recommendations",
)
async def get_recommendations(
    risk_profile: str | None = Query(None, pattern="^(conservative|moderate|aggressive)$"),
    horizon: str | None = Query(None, pattern="^(5D|10D|20D|5d|10d|20d)$", description="Trading strategy horizon: 5D (Tactical Swing), 10D (Multi-week Standard), 20D (Monthly Positional)"),
    sector: str | None = Query(None),
    limit: int = Query(20, ge=1, le=100),
    user: User = Depends(get_current_user),
):
    try:
        effective_risk = risk_profile or _get_user_risk_profile(user)
        h_tag = str(horizon).upper() if horizon else "10D"
        shared_cache_ready = await dataset_refresh_ready("recommendations")
        cache_key = (
            f"rec:list:v3:{user.id}:{effective_risk}:{h_tag}:{sector}:{limit}:"
            f"{_feature_revision()}"
        )
        cached = await cache_get(cache_key) if shared_cache_ready else None
        if cached:
            return RecommendationsListResponse(**cached)

        from app.services.recommendation_service import (
            DEFAULT_WEIGHTS,
            HORIZON_WEIGHT_PRESETS,
            RecommendationEngine,
            get_cached_recommendations,
        )

        preset_weights = HORIZON_WEIGHT_PRESETS.get(h_tag, DEFAULT_WEIGHTS)
        has_custom = bool(isinstance(getattr(user, "recommendation_weights", None), dict))
        weights = _get_user_weights(user, preset_weights) if has_custom and not horizon else preset_weights
        engine = RecommendationEngine(weights=weights)
        snapshot = (
            await run_in_threadpool(get_cached_recommendations)
            if shared_cache_ready
            else None
        )
        if snapshot:
            recommendations = engine.personalize_snapshot(snapshot, effective_risk, weights)
            if sector:
                recommendations = [r for r in recommendations if str(r.get("sector") or "").casefold() == sector.casefold()]
        else:
            recommendations = await run_in_threadpool(
                engine.get_all_recommendations,
                risk_tolerance=effective_risk,
                sector_filter=sector,
                weights=weights,
                force_refresh=not shared_cache_ready,
            )

        recommendations = [_apply_freshness_guard(r) for r in recommendations]

        if sector:
            recommendations = [
                r for r in recommendations
                if str(r.get("sector") or "").casefold() == sector.casefold()
            ]

        total_count = len(recommendations)
        recommendations = recommendations[:limit]

        items = [
            RecommendationItem(
                symbol=r["symbol"],
                name=r.get("name") or "",
                sector=_normalize_sector(r.get("sector")),
                decision=_decision_payload(r),
                components=_component_payload(r),
                market_data=_market_data_payload(r),
                risk=_risk_payload(r),
                summary=_summarize(r),
            )
            for r in recommendations
        ]

        response = RecommendationsListResponse(
            count=len(items),
            total_count=total_count,
            generated_at=datetime.now(timezone.utc),
            risk_profile=effective_risk,
            recommendations=items,
        )
        if shared_cache_ready:
            await cache_set(cache_key, response.model_dump(mode="json"), ttl_seconds=3600)
        return response

    except ServiceUnavailableError:
        raise
    except Exception as exc:
        log.exception("Failed to fetch recommendations")
        raise ServiceUnavailableError("Failed to fetch recommendations")


@router.get(
    "/recommendations/engine-weights",
    response_model=EngineWeightsResponse,
    summary="Get current or default engine weights",
)
async def get_engine_weights(
    user: User = Depends(get_current_user),
):
    try:
        from app.services.recommendation_service import DEFAULT_WEIGHTS
        user_w = _get_user_weights(user, DEFAULT_WEIGHTS)
        return EngineWeightsResponse(
            weights={
                "ml": user_w["gru"],
                "technical": user_w["technical"],
                "fundamental": user_w["fundamental"],
                "sentiment": user_w["sentiment"],
            },
        )
    except Exception:
        log.exception("Failed to get engine weights")
        raise ServiceUnavailableError("Failed to get engine weights")


@router.post(
    "/recommendations/engine-weights",
    response_model=EngineWeightsResponse,
    summary="Set custom engine weights",
)
async def set_engine_weights(
    data: EngineWeightsRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        user.recommendation_weights = {
            "gru": data.gru_weight,
            "technical": data.technical_weight,
            "fundamental": data.fundamental_weight,
            "sentiment": data.sentiment_weight,
        }
        db.add(user)
        await db.commit()
        await db.refresh(user)
        from app.core.redis import cache_invalidate, cache_invalidate_pattern
        await cache_invalidate(f"auth:user:{user.id}")
        await cache_invalidate_pattern(f"rec:list:v3:{user.id}:*")
        await cache_invalidate_pattern(f"rec:detail:v3:{user.id}:*")
        return EngineWeightsResponse(
            weights={
                "ml": data.gru_weight,
                "technical": data.technical_weight,
                "fundamental": data.fundamental_weight,
                "sentiment": data.sentiment_weight,
            },
        )
    except Exception as exc:
        raise ServiceUnavailableError("Failed to set engine weights")


@router.get(
    "/recommendations/{symbol}",
    response_model=RecommendationDetailResponse,
    summary="Get detailed recommendation for a stock",
)
async def get_recommendation_detail(
    symbol: str = PathParam(..., min_length=1, max_length=20, pattern=r"^[A-Za-z0-9.&-]+$"),
    horizon: str | None = Query(None, pattern="^(5D|10D|20D|5d|10d|20d)$", description="Trading strategy horizon: 5D (Tactical Swing), 10D (Multi-week Standard), 20D (Monthly Positional)"),
    user: User = Depends(get_current_user),
):
    try:
        symbol_upper = symbol.strip().upper()

        # Enforce KSE-100 universe constraint
        from app.data.scraper.symbol_universe import get_active_symbols
        try:
            kse_symbols = {s["symbol"].upper() for s in get_active_symbols()}
        except Exception:
            kse_symbols = set()

        if kse_symbols and symbol_upper not in kse_symbols:
            raise NotFoundError(
                f"Symbol '{symbol_upper}' is not part of the active KSE-100 universe. "
                "Stock recommendations and multi-signal synthesis are computed exclusively for KSE-100 constituent stocks."
            )

        h_tag = str(horizon).upper() if horizon else "10D"
        shared_cache_ready = await dataset_refresh_ready("recommendations")
        cache_key = (
            f"rec:detail:v3:{user.id}:{symbol_upper}:{h_tag}:{_feature_revision()}"
        )
        cached = await cache_get(cache_key) if shared_cache_ready else None
        if cached:
            return RecommendationDetailResponse(**cached)

        from app.services.recommendation_service import (
            RecommendationEngine,
            DEFAULT_WEIGHTS,
            HORIZON_WEIGHT_PRESETS,
            get_cached_recommendations,
        )

        preset_weights = HORIZON_WEIGHT_PRESETS.get(h_tag, DEFAULT_WEIGHTS)
        has_custom = bool(isinstance(getattr(user, "recommendation_weights", None), dict))
        user_weights = _get_user_weights(user, preset_weights) if has_custom and not horizon else preset_weights
        risk_profile = _get_user_risk_profile(user)
        engine = RecommendationEngine(weights=user_weights)
        snapshot = (
            await run_in_threadpool(get_cached_recommendations)
            if shared_cache_ready
            else None
        )
        rec = _personalize_snapshot_item(
            engine, snapshot, symbol_upper, risk_profile, user_weights
        )
        if rec is None:
            rec = await run_in_threadpool(
                engine.get_recommendation,
                symbol_upper,
                risk_profile,
                weights=user_weights,
            )
        if not rec:
            raise ServiceUnavailableError("Failed to fetch recommendation")

        rec = _apply_freshness_guard(rec)

        response = RecommendationDetailResponse(
            symbol=symbol_upper,
            name=rec.get("name") or symbol_upper,
            sector=_normalize_sector(rec.get("sector")),
            generated_at=datetime.now(timezone.utc),
            decision=_decision_payload(rec),
            components=_component_payload(rec),
            market_data=_market_data_payload(rec),
            risk=_risk_payload(rec),
            risk_profile=risk_profile,
            summary=_summarize(rec),
        )
        if shared_cache_ready:
            await cache_set(cache_key, response.model_dump(mode="json"), ttl_seconds=120)
        return response

    except NotFoundError:
        raise
    except ServiceUnavailableError:
        raise
    except Exception as exc:
        log.exception("Failed to fetch recommendation for %s", symbol)
        raise ServiceUnavailableError("Failed to fetch recommendation")


@router.get(
    "/recommendations/{symbol}/target-stop",
    response_model=TargetStopResponse,
    summary="Get target price and stop loss",
)
async def get_target_stop(
    symbol: str = PathParam(..., min_length=1, max_length=20, pattern=r"^[A-Za-z0-9.&-]+$"),
    user: User = Depends(get_current_user),
):
    try:
        symbol_upper = symbol.strip().upper()

        # Enforce KSE-100 universe constraint
        from app.data.scraper.symbol_universe import get_active_symbols
        try:
            kse_symbols = {s["symbol"].upper() for s in get_active_symbols()}
        except Exception:
            kse_symbols = set()

        if kse_symbols and symbol_upper not in kse_symbols:
            raise NotFoundError(
                f"Symbol '{symbol_upper}' is not part of the active KSE-100 universe. "
                "Target price and stop loss levels are computed exclusively for KSE-100 constituent stocks."
            )

        shared_cache_ready = await dataset_refresh_ready("recommendations")
        cache_key = (
            f"rec:targetstop:v3:{user.id}:{symbol_upper}:{_feature_revision()}"
        )
        cached = await cache_get(cache_key) if shared_cache_ready else None
        if cached:
            return TargetStopResponse(**cached)

        from app.services.recommendation_service import (
            RecommendationEngine,
            DEFAULT_WEIGHTS,
            get_cached_recommendations,
        )

        user_weights = _get_user_weights(user, DEFAULT_WEIGHTS)
        risk_profile = _get_user_risk_profile(user)
        engine = RecommendationEngine(weights=user_weights)
        snapshot = (
            await run_in_threadpool(get_cached_recommendations)
            if shared_cache_ready
            else None
        )
        rec = _personalize_snapshot_item(
            engine, snapshot, symbol_upper, risk_profile, user_weights
        )
        if rec is None:
            rec = await run_in_threadpool(
                engine.get_recommendation,
                symbol_upper,
                risk_profile,
                weights=user_weights,
            )
        if not rec:
            raise ServiceUnavailableError("Failed to fetch target/stop")

        rec = _apply_freshness_guard(rec)

        response = TargetStopResponse(
            symbol=symbol_upper,
            generated_at=datetime.now(timezone.utc),
            decision=_decision_payload(rec),
            market_data=_market_data_payload(rec),
            risk=_risk_payload(rec),
            risk_profile=risk_profile,
        )
        if shared_cache_ready:
            await cache_set(cache_key, response.model_dump(mode="json"), ttl_seconds=120)
        return response

    except NotFoundError:
        raise
    except ServiceUnavailableError:
        raise
    except Exception as exc:
        log.exception("Failed to fetch target/stop for %s", symbol)
        raise ServiceUnavailableError("Failed to fetch target/stop")
