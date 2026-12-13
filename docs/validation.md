# Validation methodology

Historical provider inputs and numerical results remain local. The repository distributes the model, configuration, evaluation code and synthetic tests, without a historical market dataset or empirical results archive.

Each normal update writes `gold/<run-id>/validation.json` and `sensitivity.json` under the configured data directory. `dashboard.json`, retained bronze inputs and configuration hashes support reproducible offline replay with `npm run rebuild`.

Validation records regime occupancy, episode durations, transitions and fixed forward outcomes over 5, 21 and 63 sessions. Returns use the price index; future realized volatility uses sample standard deviation of log returns annualized with 252 sessions. Drawdown includes the starting close and the maximum subsequent closing peak-to-trough decline. Incomplete forward horizons are excluded. Boundary episodes remain censored observations.

Sensitivity compares fixed unsmoothed/stateless, VIX-only, realized-only and longer-EMA variants. No parameters are fitted. Overlapping windows and serially correlated samples prevent treating these descriptive comparisons as independent observations or proof of trading performance.

## Verification

Run `npm test`, `npm run typecheck` and `npm run build`. Synthetic cases cover numerical boundaries, warm-up, session alignment, missing inputs, causal replay, historical corrections, persisted restart, offline checksums and failed-refresh preservation. Monthly-zone fixtures use invented prices rather than retained provider quotes.

The runtime calendar includes known exceptional closures; updates may be required for future announcements. Historical inputs can be latest-vintage rather than original releases. A reproducible replay is not proof that historical provider corrections were available at the time.

See [data boundaries and sharing](data-policy.md) before publishing any local output.
