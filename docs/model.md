# Regime model

The proposed baseline is implemented from the [supplied specification](stock-market-regime-specification.md). The six stable states are Stable bull, Volatile bull, Quiet sideways, Choppy market, Slow bear and Volatile bear (IDs 1–6). They describe market conditions, not Buy/Sell instructions or probabilities.

- Trend: 21 / 63 / 126-session volatility-adjusted log momentum, weighted 20 / 50 / 30%, normalized with `100 * tanh(momentum)`.
- Volatility: 21-session sample realized volatility, annualized using 252 sessions, and VIX. Each is ranked against its own 756 preceding values with exact empirical midranks. Blend: 40% realized / 60% implied.
- Both raw scores get recursive span-5 EMA initialized from the first fully valid pair. Trend initializes at ±25; enters at ±30 and exits at ±20, with direct reversals. High volatility initializes at 70, enters at 75 and exits at 65.
- Full default warm-up is **778 consecutive aligned closes**. Missing inputs remain unavailable, never neutral or forward-filled. Gaps reset continuous state and require full valid windows before reinitialization. Repairs and configuration changes replay history deterministically.

All parameters are validated in [config/regime.json](../config/regime.json). A config hash and model version accompany every result. Span 1 disables smoothing; `hysteresis: false` uses instantaneous thresholds each session. The UI shows effective states and instantaneous descriptions explicitly because hysteresis can make them differ.

The application version and model version are separate. Changing the application UI does not imply a model change. Model changes must retain configuration hashes, causal replay and documented migration.
