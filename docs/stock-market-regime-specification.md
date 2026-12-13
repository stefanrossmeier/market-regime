# Stock Market Regime Detection — Implementation Specification

**Version:** 1.0\
**Status:** Proposed baseline; parameters are hypotheses to validate, not empirically optimized defaults.\
**Target:** Existing stock market analysis implementation\
**Frequency:** Daily, after the relevant market closing data is available

## 1. Instructions for Codex

Use this document to improve the existing implementation of stock market regime detection. Treat it as a functional and technical specification, not as a requirement to rewrite the application or introduce a particular programming language, framework, database, or data provider.

1. Inspect the existing repository, architecture, data providers, indicators, configuration, interfaces, persistence, and tests before making changes.
2. Identify which requirements are already implemented, which differ, and which are missing. Reuse existing components when suitable; avoid unnecessary refactoring and dependencies.
3. Implement the mandatory baseline in Sections 3–10, preserving existing public interfaces and behavior where practical. If a breaking change is unavoidable, document it and provide a migration path.
4. Keep model parameters configurable and separate data acquisition, feature calculation, classification, state management, and presentation.
5. Add automated tests covering numerical correctness, causal processing, state transitions, data quality, and backward compatibility. Run the relevant test suite and report actual results.
6. If historical data is available, implement or reuse a reproducible historical replay and produce the validation metrics described in Section 11. Do not invent backtest results if data is unavailable.
7. Optional enhancements in Sections 12–13 should not delay or silently alter the baseline. Add them only when useful and compatible with the existing architecture.
8. In the implementation summary, document modified files, assumptions, deviations from this specification, configuration defaults, tests executed, unresolved issues, and how to run or integrate the model.

Do not hard-code today's market regime, infer missing market data, or describe the proposed model as proven without validation. Do not introduce automated trade execution as part of this task.

## 2. Objective and scope

Determine the **currently dominant regime of the broad US equity market** from observable daily market quotes. Return one mutually exclusive regime label, together with continuous trend and volatility measurements and enough diagnostic information to explain the classification.

The primary use case is descriptive, medium-term market state identification, not forecasting market direction, timing individual trades, or diagnosing the macroeconomic business cycle.

### Required outputs

- One dominant regime from a fixed set of six states.
- Trend score in the range [-100, +100], with direction and strength.
- Volatility score in the range [0, 100], with volatility category.
- Absolute realized and implied volatility measurements.
- Raw and smoothed scores, effective date, and source-data quality/status.
- Regime duration, previous regime, and indication of a regime transition.

The model describes the S&P 500 as a proxy for the broad US stock market. Its classification does not automatically generalize to other countries, sectors, or individual stocks.

## 3. Regime taxonomy

The regime is the Cartesian product of three directional trend states and two volatility states. The two axes are conceptually distinct, but need not be statistically independent (the trend feature itself is volatility-adjusted).

|  ID | Stable machine identifier | Display name          | Directional state | Volatility state |
| --: | ------------------------- | --------------------- | ----------------- | ---------------- |
|   1 | `STABLE_BULL`             | Stable bull market    | Bullish           | Non-high         |
|   2 | `VOLATILE_BULL`           | Volatile bull market  | Bullish           | High             |
|   3 | `QUIET_SIDEWAYS`          | Quiet sideways market | Neutral           | Non-high         |
|   4 | `CHOPPY_MARKET`           | Choppy market         | Neutral           | High             |
|   5 | `SLOW_BEAR`               | Slow bear market      | Bearish           | Non-high         |
|   6 | `VOLATILE_BEAR`           | Volatile bear market  | Bearish           | High             |

`NON_HIGH` includes low and normal volatility. `HIGH` includes high and extreme volatility. Names are descriptive labels: `VOLATILE_BEAR` may encompass crisis conditions, but is not sufficient evidence to diagnose a financial crisis. `QUIET_SIDEWAYS` does not imply mean reversion; `SLOW_BEAR` does not guarantee a slow price decline. These states are not the conventional 20% drawdown definition of bull or bear markets.

Use stable IDs internally and human-readable display labels at the presentation boundary. Do not create additional baseline regimes for transitions, missing data, or extreme volatility; represent those separately as status or diagnostics.

## 4. Input data and temporal alignment

### 4.1 Mandatory series

| Series              | Example symbols / source identifiers | Required observation      | Purpose                                    |
| ------------------- | ------------------------------------ | ------------------------- | ------------------------------------------ |
| S&P 500 price index | Yahoo Finance `^GSPC`; FRED `SP500`  | Daily closing index level | Directional trend and realized volatility  |
| Cboe VIX index      | Yahoo Finance `^VIX`; FRED `VIXCLS`  | Daily closing VIX level   | Forward-looking, option-implied volatility |

Use the existing provider where reliable; these symbols are illustrative and provider-specific. VIX is an index, not a VIX futures contract or an exchange-traded volatility product. Its level is expressed in annualized volatility percentage points (e.g., 20 means approximately 20%, not 0.20).

Reference sources:

- S&P 500: https://fred.stlouisfed.org/series/SP500
- VIX: https://fred.stlouisfed.org/series/VIXCLS
- Cboe VIX historical data: https://www.cboe.com/tradable_products/vix/vix_historical_data

The FRED S&P 500 series has limited historical coverage; use a suitable licensed or otherwise available provider for longer validation histories. Check provider terms and actual data availability. This specification does not mandate or implement a specific data subscription.

### 4.2 Data handling

- Use US equity trading-session dates in the `America/New_York` market timezone. Normalize provider timestamps to their correct session dates before joining series; respect holidays, early closes, and daylight saving time.
- Process observations in ascending session order, with exactly one valid final close per series and session. Deduplicate identical observations; resolve or explicitly reject conflicting duplicates.
- Use only finalized closes available at the time of calculation. The S&P 500 and VIX need not finalize at the same clock time; wait for both. Do not treat intraday quotes as finalized daily inputs.
- Require finite, strictly positive price-index levels and VIX observations. Treat missing, nonfinite, zero, and negative observations as invalid inputs.
- Do not silently forward-fill a missing VIX close, interpolate missing prices, substitute another index, or compress missing expected sessions out of return windows. Fetch/repair the missing data or mark affected calculations unavailable.
- Calculate on consecutive valid sessions for each feature. If a required historical window has gaps, that feature is unavailable until the window is repaired or enough new valid observations exist.
- Persist or return the effective session date and data availability timestamp. No observation dated or published after the calculation cutoff may be used. Historical replay assumes end-of-session availability unless more precise point-in-time records are available.
- Do not mix a price index and a total-return index within the same series. If using a proxy such as adjusted SPY instead, make this a separately identified model configuration and revalidate it.

### 4.3 History and warm-up

Recommended initial fetch: at least five years of daily quotes; minimum validation history is discussed in Section 11.

With the default configuration, 778 consecutive valid S&P 500 closing prices and aligned VIX history are sufficient for the first full raw score: 21 preceding returns for each realized-volatility value and 756 preceding realized-volatility observations for its percentile reference, plus the current close. The VIX percentile alone requires 757 observations, and the longest trend horizon requires 127 prices.

Use an explicit `INSUFFICIENT_HISTORY` status until all required inputs are available. Do not use partial windows or label warm-up sessions neutral. Initialize smoothing and regime state on the first fully valid score pair, then process every subsequent valid session in order. Longer history before the first reported date is preferable to reduce initialization effects.

## 5. Trend engine

### 5.1 Daily log returns

For close `P[t]` on session `t`:

```text
r[t] = ln(P[t] / P[t-1])
```

Returns are dimensionless decimals. Do not multiply by 100 for internal trend calculations.

### 5.2 Volatility-adjusted momentum

For each lookback `n` in {21, 63, 126} trading sessions:

```text
L_n[t] = ln(P[t] / P[t-n])
s_n[t] = sample_std(r[t-n+1], ..., r[t])
M_n[t] = L_n[t] / (s_n[t] * sqrt(n))
```

Use sample standard deviation (`ddof = 1`) of exactly `n` daily log returns. The denominator is not annualized. The return numerator uses exactly the same `n` return intervals as the denominator.

If `s_n[t]` is less than or equal to `epsilon` (default `1e-12`):

- If `abs(L_n[t]) <= epsilon`, set `M_n[t] = 0` (flat price path).
- Otherwise divide by `max(s_n[t], epsilon) * sqrt(n)` and allow the subsequent `tanh` transform to saturate. Emit a near-zero-variance diagnostic for this edge case.

Use finite checks and numerically stable math. Do not silently replace unavailable observations with zero momentum.

### 5.3 Aggregate and normalize

| Lookback | Interpretation            | Weight |
| -------: | ------------------------- | -----: |
|       21 | Approximately one month   |   0.20 |
|       63 | Approximately one quarter |   0.50 |
|      126 | Approximately six months  |   0.30 |

```text
M[t] = 0.20*M_21[t] + 0.50*M_63[t] + 0.30*M_126[t]
T_raw[t] = 100 * tanh(M[t])
```

Validate nonnegative weights summing to one. The raw trend score is bounded in [-100, +100]. It measures multi-horizon volatility-adjusted directional momentum, not a probability, a regression slope, a formal significance test, or a forecast of future returns.

### 5.4 Smoothing and descriptive strength

Smooth the raw score as specified in Section 7 to obtain `T[t]`, the effective trend score.

Derive **instantaneous direction** and **strength** from the effective score using these nonoverlapping boundaries:

| Effective score | Instantaneous direction | Strength |
| --------------- | ----------------------- | -------- |
| T <= -60        | Bearish                 | Strong   |
| -60 < T <= -25  | Bearish                 | Moderate |
| -25 < T < 25    | Neutral                 | Weak     |
| 25 <= T < 60    | Bullish                 | Moderate |
| T >= 60         | Bullish                 | Strong   |

The dominant regime's directional state uses hysteresis (Section 8), so it can temporarily differ from instantaneous direction. Expose both explicitly instead of presenting inconsistent labels as an error.

## 6. Volatility engine

### 6.1 Realized volatility

Calculate 21-session annualized realized volatility from daily log returns:

```text
RV_21_pct[t] = 100 * sqrt(252) * sample_std(r[t-20], ..., r[t])
```

Use sample standard deviation (`ddof = 1`) and 252 trading sessions per year by default. `RV_21_pct` is expressed in percentage points, comparable in units (but not definition or horizon) to the VIX index level.

### 6.2 Implied volatility

```text
IV_pct[t] = VIX_close[t]
```

VIX reflects option-implied, annualized volatility over approximately the next 30 calendar days. It is not a forecast of market direction and may embed a volatility risk premium.

### 6.3 Historical percentile normalization

For each series independently, compare the current value against the preceding `W = 756` valid consecutive session observations of that same feature, excluding the current observation.

Use this deterministic empirical midrank convention (all comparisons are on unrounded values):

```text
PR(x[t]) = 100 * (count(x[i] < x[t]) + 0.5 * count(x[i] == x[t])) / W
for i in [t-W, ..., t-1]
```

- Below all reference values: 0.
- Above all reference values: 100.
- Equal to every reference value: 50.
- Do not substitute a full-sample rank, include future observations, or rank realized volatility and VIX against a shared distribution.
- Require a complete historical reference window; never use a partially populated window without a separately validated configuration.

### 6.4 Aggregate and categorize

```text
RV_percentile[t] = PR(RV_21_pct[t])
VIX_percentile[t] = PR(IV_pct[t])
V_raw[t] = 0.40*RV_percentile[t] + 0.60*VIX_percentile[t]
```

The proposed higher implied-volatility weight is a design choice intended to reflect option-market expectations; validate it against alternatives.

Smooth to obtain the effective volatility score `V[t]` (Section 7).

| Effective score | Instantaneous volatility category |
| --------------- | --------------------------------- |
| 0 <= V < 25     | `LOW`                             |
| 25 <= V < 70    | `NORMAL`                          |
| 70 <= V < 90    | `HIGH`                            |
| 90 <= V <= 100  | `EXTREME`                         |

The combined score is a weighted blend of two historical percentile ranks, not itself necessarily a percentile of any particular distribution. A prolonged high-volatility reference period can make objectively elevated volatility appear relatively normal. Always retain the absolute VIX and realized volatility values and the raw percentiles. The baseline intentionally has no absolute VIX override; optional stress flags may be added without changing the dominant regime.

## 7. Score smoothing

Apply an exponential moving average independently to both raw scores, with default span `N = 5` and `alpha = 2/(N+1)`.

```text
T[t] = alpha*T_raw[t] + (1-alpha)*T[t-1]
V[t] = alpha*V_raw[t] + (1-alpha)*V[t-1]
```

Initialize each EMA at its first fully valid raw score. Equivalent to recursive EMA with `adjust=false`; no implicit zero initialization or centered window.

- Raw scores and effective scores must both be exposed.
- Keep full precision internally; only round for display.
- Do not update either EMA on an invalid score pair. Preserve the last valid result with stale status, then repair and replay the missing history. If a gap cannot be repaired, resume only after full valid windows are restored and reset the EMA and regime initialization, marking a state discontinuity.
- Repeated requests for the same finalized session must be idempotent and must not apply the EMA twice.

Smoothing reduces noise but delays response to abrupt market changes. Preserve raw VIX and `V_raw` for fast stress diagnostics.

## 8. Stateful regime classification

### 8.1 Initial state or stateless mode

Using the effective scores:

```text
trend_state = BULLISH if T >= 25
              BEARISH if T <= -25
              NEUTRAL otherwise

volatility_state = HIGH if V >= 70
                   NON_HIGH otherwise
```

These thresholds initialize the state when no valid prior state exists. They also define a useful stateless comparison model for validation. The operational baseline then applies hysteresis, not this stateless rule on every session.

### 8.2 Directional hysteresis (exact transition logic)

| Previous direction | Conditions, evaluated in order | Next direction              |
| ------------------ | ------------------------------ | --------------------------- |
| `NEUTRAL`          | T >= 30                        | `BULLISH`                   |
|                    | T <= -30                       | `BEARISH`                   |
|                    | Otherwise                      | `NEUTRAL`                   |
| `BULLISH`          | T <= -30                       | `BEARISH` (direct reversal) |
|                    | T <= 20                        | `NEUTRAL`                   |
|                    | Otherwise                      | `BULLISH`                   |
| `BEARISH`          | T >= 30                        | `BULLISH` (direct reversal) |
|                    | T >= -20                       | `NEUTRAL`                   |
|                    | Otherwise                      | `BEARISH`                   |

Direct reversals are intentionally allowed when the opposite entry threshold is met. Test exact boundaries and precedence. Do not require an artificial one-day neutral state.

### 8.3 Volatility hysteresis

| Previous volatility state | Condition | Next state |
| ------------------------- | --------- | ---------- |
| `NON_HIGH`                | V >= 75   | `HIGH`     |
| `NON_HIGH`                | V < 75    | `NON_HIGH` |
| `HIGH`                    | V <= 65   | `NON_HIGH` |
| `HIGH`                    | V > 65    | `HIGH`     |

### 8.4 Dominant regime mapping

Map the two hysteretic states using Section 3. Update both axes atomically for each valid session, based on the previous session's respective states and the current scores.

```text
(BULLISH, NON_HIGH) -> STABLE_BULL
(BULLISH, HIGH)     -> VOLATILE_BULL
(NEUTRAL, NON_HIGH) -> QUIET_SIDEWAYS
(NEUTRAL, HIGH)     -> CHOPPY_MARKET
(BEARISH, NON_HIGH) -> SLOW_BEAR
(BEARISH, HIGH)     -> VOLATILE_BEAR
```

Example: a market previously in `BULLISH` with `T=23` remains bullish even though its instantaneous trend direction is neutral. Likewise, a previously high-volatility market at `V=68` remains high while the instantaneous category is normal. Expose these distinctions in the result.

### 8.5 State tracking and persistence

- `regime_changed`: true only when the newly computed regime differs from the previous valid continuous regime; false on initial classification.
- `regime_duration_sessions`: inclusive number of consecutive classified trading sessions in the current regime; starts at 1 on initialization or a change.
- `regime_start_date`: session date when the current continuous regime began.
- `previous_regime`: most recent _different_ regime immediately before the current regime began; null when unknown or initialized without a predecessor. Retain it until the next transition.
- `previous_session_regime`: regime on the immediately preceding classified session in the continuous sequence; null on initialization.
- Persist both axis states, EMA values, latest processed session, and regime metadata, or rebuild them deterministically from the same historical data and configuration.
- On historical corrections, out-of-order observations, model-version changes, or changes to configuration, invalidate affected state and replay from a suitable earlier checkpoint or from the beginning of the valid history. Do not mix state across incompatible model versions/configurations.
- Duration is a trading-session count, not a calendar-day count. Do not count unclassified sessions or pretend continuity across an unrecoverable gap.

## 9. Result contract and status handling

Adapt the field names to existing conventions if needed, but preserve their semantics and units. The following JSON is illustrative, not a live quote calculation.

```json
{
  "model_version": "1.0.0",
  "market": "SP500",
  "frequency": "DAILY",
  "as_of_session": "2025-01-15",
  "calculated_at": "2025-01-15T22:00:00Z",
  "status": "OK",
  "regime_id": 1,
  "regime": "STABLE_BULL",
  "regime_label": "Stable bull market",
  "trend": {
    "raw_score": 75.0,
    "score": 72.4,
    "state": "BULLISH",
    "instantaneous_direction": "BULLISH",
    "strength": "STRONG"
  },
  "volatility": {
    "raw_score": 29.0,
    "score": 28.1,
    "state": "NON_HIGH",
    "instantaneous_category": "NORMAL",
    "realized_volatility_pct": 12.4,
    "implied_volatility_pct": 15.8,
    "realized_volatility_percentile": 20.0,
    "vix_percentile": 35.0
  },
  "regime_duration_sessions": 43,
  "regime_start_date": "2024-11-13",
  "previous_regime": "VOLATILE_BULL",
  "previous_session_regime": "STABLE_BULL",
  "regime_changed": false,
  "data_quality": {
    "sp500_session": "2025-01-15",
    "vix_session": "2025-01-15",
    "warnings": []
  }
}
```

Example status values (map to existing status types where appropriate):

| Status                 | Meaning                                                                     | Regime output                                                                 |
| ---------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `OK`                   | All required data valid for the latest eligible session                     | Current classification                                                        |
| `INSUFFICIENT_HISTORY` | Full feature windows not yet available                                      | Null if no prior valid result                                                 |
| `STALE`                | Latest eligible session is not fully available; a prior valid result exists | Last valid classification, with its original effective date and stale warning |
| `INVALID_DATA`         | Malformed or invalid source data prevents a valid classification            | Null, or explicitly marked last valid result if available                     |

Define latest eligible session using the market calendar and both providers' final-data availability policy. Before today's closes are due, the last finalized session can legitimately be `OK`; weekends and holidays do not make a daily model stale merely because no session occurred. Distinguish stale market results from a fetch failure. Keep the last valid result's score values, duration, and transition metadata unchanged; do not imply that a stale result is current. Do not use a fabricated numeric score or regime as an error fallback.

Include configuration identity (version or reproducible hash), data provenance, individual horizon momentum values and raw feature values where compatible with existing diagnostics. A numeric score is not a regime confidence probability; do not expose one as such.

## 10. Configuration and implementation architecture

### 10.1 Baseline defaults

Illustrative YAML (adapt to the existing configuration mechanism):

```yaml
market_regime:
  model_version: "1.0.0"
  frequency: DAILY
  market_timezone: America/New_York
  annualization_sessions: 252
  trend:
    lookbacks: [21, 63, 126]
    weights: [0.20, 0.50, 0.30]
    epsilon: 1.0e-12
    initial_direction_threshold: 25
    strong_threshold: 60
    entry_threshold: 30
    exit_threshold: 20
  volatility:
    realized_lookback: 21
    percentile_lookback: 756
    realized_weight: 0.40
    implied_weight: 0.60
    low_boundary: 25
    high_boundary: 70
    extreme_boundary: 90
    high_entry_threshold: 75
    high_exit_threshold: 65
  smoothing:
    ema_span: 5
  hysteresis:
    enabled: true
```

Validate configuration before use: positive integer windows (standard deviation windows >= 2), nonnegative weights summing to 1, finite positive epsilon, positive EMA span, ordered boundaries within valid score ranges, and exit < initial threshold < entry for each hysteresis axis (using positive magnitudes for trend). Strong threshold must be at least the trend entry threshold. Reject invalid configurations explicitly. For nondefault windows recompute required history dynamically. Span 1 disables smoothing; disabling hysteresis uses the stateless rules each session.

### 10.2 Logical components

```mermaid
flowchart TD
  A[Market data provider] --> B[Session alignment and data validation]
  B --> C[Trend features and raw score]
  B --> D[Volatility features and raw score]
  C --> E[Score smoothing]
  D --> E
  E --> F[Hysteresis state machine]
  G[Prior valid state] --> E
  G --> F
  F --> H[Regime mapping and metadata]
  H --> I[Persist state and expose result]
  I --> G
```

Use testable, preferably pure functions for feature calculations and transition logic; isolate provider calls and persistence. Support both batch historical replay and single-session incremental update with consistent results. Existing application conventions take precedence over suggested function names.

```text
validate_and_align_quotes(prices, vix, calendar)
compute_trend_features(price_history, config)
compute_volatility_features(price_history, vix_history, config)
update_ema(raw_scores, previous_state, config)
update_axis_states(effective_scores, previous_state, config)
map_regime(trend_state, volatility_state)
update_regime_metadata(regime, session, previous_state)
classify_session(aligned_history, previous_state, config)
replay_history(aligned_history, config)
```

A daily update should be triggered after both final closes are available, or through the application's existing scheduler/event pipeline. Retrying the same session must be safe. Persist results atomically if the existing application supports concurrent or scheduled updates.

## 11. Testing and historical validation

### 11.1 Mandatory acceptance tests

Use synthetic input fixtures independent of live network data. Set numerical tolerances appropriate to the language and floating-point implementation; compare unrounded internal scores.

| Test                                                             | Expected outcome                                                                            |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Flat positive index prices                                       | All momentum components and trend score equal 0; realized volatility 0                      |
| Constant positive log-return path                                | Near-zero variance handled without NaN/Inf; trend saturates positive                        |
| Constant negative log-return path                                | Near-zero variance handled without NaN/Inf; trend saturates negative                        |
| Sample standard deviation                                        | Matches hand-calculated fixture with `ddof=1`                                               |
| Lookback indexing                                                | n returns use n+1 prices; no extra or omitted session                                       |
| Percentile lower/upper extremes                                  | 0 / 100                                                                                     |
| Percentile tie fixture: history [10, 20, 20, 40], current 20     | 50                                                                                          |
| Percentile all equal                                             | 50                                                                                          |
| Weighted volatility example: RV percentile 20, VIX percentile 35 | Raw volatility score 29                                                                     |
| Weighted trend example: M21=1, M63=0.5, M126=0                   | M=0.45; trend score approximately 42.19                                                     |
| EMA span 5, previous EMA 30, new raw score 60                    | New EMA 40                                                                                  |
| Exact score boundaries                                           | Categories and transitions follow Sections 5–8                                              |
| All six state pairs                                              | Correct stable identifier and numeric ID                                                    |
| Bullish hysteresis                                               | Enter at 30; stay at 25 and 21; exit at 20                                                  |
| Bearish hysteresis                                               | Enter at -30; stay at -25 and -21; exit at -20                                              |
| Direct reversals                                                 | Bullish to bearish at -30; bearish to bullish at +30                                        |
| Volatility hysteresis                                            | Enter high at 75; stay high at 70 and 66; exit at 65                                        |
| Warm-up                                                          | No full result at 777 aligned prices with defaults; first valid result at 778               |
| Missing/invalid quote                                            | No fabricated return or new regime; explicit status                                         |
| Weekend/holiday                                                  | No artificial trading session or stale status solely due to calendar gap                    |
| Regime duration                                                  | First valid session = 1; unchanged regime increments; transition resets to 1                |
| Initial regime                                                   | Previous regime null; regime_changed false                                                  |
| Duplicate session update                                         | No repeated EMA update, duration increment, or duplicate transition                         |
| Batch versus incremental                                         | Same output and state from identical history and parameters                                 |
| Restart from persisted state                                     | Same results as uninterrupted processing                                                    |
| Historical correction                                            | Affected states are replayed; no stale checkpoint contamination                             |
| Causality / future append                                        | Appending or changing future quotes cannot change earlier outputs under fixed configuration |
| Invalid configuration                                            | Reject explicitly rather than silently normalizing or guessing                              |

Add a representative transition-sequence test with both axes changing on the same session. Include an unrepairable-gap/reset test and a data finalization test. If the application's test suite contains integration tests, exercise its real output/API mapping and data-provider adapter as appropriate.

### 11.2 Historical replay and metrics

Aim for 10–20 years or more of historical data where available and permitted, plus warm-up history preceding the evaluation interval. Keep source, date range, model/config version, and any gaps documented. Evaluate using chronologically ordered, causal features and state transitions.

For each regime calculate:

- Number and fraction of valid classified sessions.
- Number of continuous episodes and mean/median episode duration.
- Transition counts and empirical transition probabilities (including self-transitions); report observations per row.
- Overall regime changes per year and proportion of very short episodes.
- Conditional forward 5-, 21-, and 63-session returns, including mean, median, dispersion, and negative-return frequency.
- Conditional forward realized volatility over corresponding horizons.
- Drawdown distribution (define clearly whether within episode or over a fixed forward horizon; report consistently).

Use forward outcomes only for evaluation, never as classifier inputs. Exclude incomplete forward horizons at the end of the dataset. Report sample sizes; overlapping forward windows and serially correlated regimes mean observations are not independent. If estimating uncertainty, use a time-series-aware method (e.g., block bootstrap), not naive independent-observation inference.

Review regime timelines around known historical episodes if the data covers them: the 2008 financial crisis, the 2017 low-volatility rally, the 2020 COVID crash and recovery, and the 2022 bear market. These are qualitative sanity checks, not ground-truth labels to force the model to reproduce.

### 11.3 Robustness and out-of-sample validation

Compare at least these baseline variants where feasible:

- Stateless classification versus EMA plus hysteresis.
- VIX-only versus realized-volatility-only versus blended volatility.
- Reasonable changes in trend weights, lookbacks, thresholds, percentile window, and smoothing span.

Use chronological development/validation/test splits or walk-forward analysis. Lock model parameters before evaluating the held-out period; do not optimize thresholds on the entire history and then report that same history as out-of-sample. Keep data available at the time of each historical session and avoid future-informed preprocessing.

Assess stability, classification latency, episode length, interpretability, and sensitivity to parameter choices. There is no universal ground truth for market regimes; evaluation should test whether the states exhibit persistent, distinct, economically meaningful behavior rather than claim classification accuracy against invented labels.

No numerical performance guarantee or minimum trading return is specified. Any trading-strategy evaluation is a separate task, with execution timing, costs, and risk constraints.

## 12. Optional quote-based enhancements

Add these as separate diagnostics first. Do not silently feed them into the six-state classifier or change regime thresholds. Any expanded scoring model needs its own version, configuration, and validation.

| Diagnostic                 | Example instruments                   | Measurement                                                   | Interpretation / limitation                                                                                 |
| -------------------------- | ------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Market participation proxy | `RSP`, `SPY`                          | Adjusted-close ratio RSP/SPY and its 21/63-session log change | Rising ratio indicates equal-weight relative strength, not direct constituent breadth                       |
| Small-cap participation    | `IWM`, `SPY`                          | Adjusted-close ratio IWM/SPY and its 21/63-session log change | Relative small-cap strength; factor and sector exposures can also drive the ratio                           |
| Growth leadership          | `^NDX`, `^GSPC`                       | Ratio of comparable index levels and its log change           | Growth/large-cap leadership proxy; not pure factor exposure                                                 |
| Volatility term structure  | `^VIX`, `^VIX3M` (provider-dependent) | VIX/VIX3M                                                     | Above 1 indicates elevated near-term implied volatility relative to three months; not the VIX futures curve |
| Credit risk appetite proxy | `HYG`, `LQD`                          | Adjusted-close ratio HYG/LQD and its log change               | Rough proxy; different interest-rate durations and distributions complicate interpretation                  |
| Direct drawdown            | S&P 500                               | P[t]/max(P[t-251], ..., P[t]) - 1                             | Distance below trailing 252-session closing high; distinct from volatility-adjusted trend                   |

For adjusted-price ETF ratios use a consistent dividend/split adjustment convention and common aligned sessions. For historical replay use point-in-time-consistent data where available; do not mix adjusted and unadjusted series. Optional data failures must not invalidate an otherwise valid baseline classification.

Potential absolute stress flags: `VIX >= 30`, `RV_21_pct >= 30`, or `VIX/VIX3M > 1`. These thresholds are illustrative and require validation. Keep them separate from the relative volatility score and report their inputs, effective date, and availability. Do not label every high-volatility bear regime a crisis.

If true constituent breadth is desired later, use a point-in-time S&P 500 constituent universe and the fraction above their 50- or 200-session moving averages, guarding against survivorship bias. Credit spreads, such as a high-yield option-adjusted spread, may be cleaner than ETF ratios if non-quote data is acceptable.

## 13. Optional research extension: Hidden Markov Model (HMM)

Treat an HMM as a challenger model, not an automatic replacement for the deterministic baseline.

Potential feature vector:

- 21- and 63-session S&P 500 log returns.
- 21-session realized volatility.
- VIX close.
- VIX/VIX3M ratio, when available.
- Trailing drawdown.

Experiment with 3–6 latent states, using training-only feature scaling and fitted parameters. Latent states need not match the six deterministic regimes. Assign economic labels from training-period state characteristics and address label switching when retraining. Evaluate the stability of learned states, transition matrices, and results across seeds/model choices.

For live use return the maximum **filtered** state probability and the full probability vector, calculated only from observations available through the effective session. Do not use whole-sequence smoothed posteriors or full-history Viterbi paths for live-equivalent historical classifications. Even filtered probabilities are contaminated if parameters/scalers were fit using future data; fit only on the training history available at each evaluation point.

Compare the HMM with the deterministic baseline in a causal walk-forward evaluation. Do not represent deterministic trend or volatility scores as probabilities. Forecasting future regimes using a transition matrix is outside the baseline scope.

## 14. Definition of done

The implementation is complete when:

- [ ] Existing code has been inspected and compatible components reused.
- [ ] Daily S&P 500 and VIX closing data are validated and aligned by session.
- [ ] Trend and volatility features, normalized scores, EMA, and exact hysteresis transitions are implemented.
- [ ] One of the six stable regime IDs is returned for every fully valid session, with the required measurements and state metadata.
- [ ] Missing, stale, invalid, and insufficient-history states are handled without fabricated values.
- [ ] Batch replay, incremental processing, duplicate handling, and restart/replay are consistent and causal.
- [ ] Defaults are configurable, validated, and documented; output indicates model/config identity.
- [ ] Relevant unit and integration tests pass, with actual results reported.
- [ ] Historical replay and metrics are available or the missing data/dependency blocker is explicitly documented.
- [ ] Existing API/UI integration is updated as necessary; no unrequested trade execution or unrelated rewrites are introduced.
- [ ] Implementation summary lists decisions, deviations, validation results, limitations, and instructions to run the system.

## 15. Design limitations and decisions to validate

- The six-state taxonomy, lookbacks, weights, percentile convention, thresholds, and smoothing span are proposed design parameters, not industry standards or backtested optimal settings.
- Volatility-adjusted momentum can weaken during high-volatility directional moves; trend and volatility axes are therefore not statistically independent.
- Multi-horizon momentum, EMA, and hysteresis intentionally favor persistence and can delay detection of abrupt reversals. The raw scores and absolute volatility measures remain useful diagnostics.
- Rolling percentiles measure relative rather than absolute risk. A long stressed period can raise the historical reference distribution.
- Hysteresis makes the classification path-dependent. Identical current scores may yield different regimes depending on prior state; preserve state or replay history.
- Daily closing-data analysis is not an intraday regime detector. The most recent valid session may differ from the current real-time market environment.
- The baseline uses broad US large-cap equities as a proxy. Other equity markets may require different volatility inputs, calendars, and calibration.
- Exact percentile tie handling, EMA initialization, direct-reversal precedence, warm-up calculation, and gap/replay semantics are implementation decisions explicitly defined here to make the earlier conceptual proposal reproducible.
- The existing repository, live market quotes, and historical performance have not been inspected or verified in preparing this document. Codex must assess the actual implementation and data before asserting compatibility or performance.

**Core principle:** Identify the current market environment first. Treat prediction, trading decisions, and more complex models as separate, independently validated extensions.
