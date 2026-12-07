# Recommendation API response contract

Recommendation responses now group fields by purpose and omit raw per-indicator diagnostics:

- List and detail items use `decision`, `components`, `market_data`, and `risk` objects. Each component reports its score, availability, configured weight, and effective weight. Unavailable scores are `null`, not zero, and include an `availability_reason`.
- `GET /api/v1/recommendations/{symbol}/target-stop` returns the same grouped decision, market data, and risk objects.
- `GET /api/v1/recommendations/engine-weights` returns `{"weights":{"ml":0.30,"technical":0.25,"fundamental":0.25,"sentiment":0.20}}` by default. POST accepts the legacy flat weight request (including `gru_weight`) and returns the grouped shape. Older saved three-source preferences retain a zero sentiment weight until updated.

## Fields to display

- Read the actionable direction and reason from `decision`; `confidence` is heuristic signal strength, not a probability.
- Read component scores and availability from `components`. Missing sources have `score: null` plus `availability_reason`; the service reweights the available components.
- Read `market_data.analysis_freshness` and its age fields before displaying a recommendation. Analysis at least five trading days old, or with unknown/missing freshness, is stale: directional signals are downgraded to HOLD, confidence is set to zero, and risk levels are withheld. An existing HOLD remains a HOLD. `decision.suppressed` and `decision.suppression_reason` are set only when a directional signal was downgraded.
- For BUY/SELL, `risk.target_price` and `risk.stop_loss` are directional ATR-based levels. For HOLD, the compatibility `target_price`/`stop_loss` fields mirror the high/low of `risk.expected_range` when a valid range exists; `risk.explanation` and the summary clarify that these are an ATR volatility envelope, not a directional target/stop or forecast. If no valid range is available, the levels are null and the summary explains freshness or missing inputs.
- Prices and ATR levels are in `market_data.currency` (PKR). These values are volatility estimates, not forecasts or execution guarantees.
- `generated_at` is when the API assembled the response, not when market data was last updated. In list responses, `count` is returned after `limit`; `total_count` is the number matching filters before the limit.

The Android client is under `android/` and should bind HOLD cards to the expected range separately from directional BUY/SELL levels.
