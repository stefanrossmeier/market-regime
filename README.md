# Market Regime

A local daily S&P 500 chart with six market regimes derived from directional momentum and realized / implied volatility. Choose a time span and inspect the background bands. Toggle **Log scale** to compare percentage moves; linear scale is the default. Both views use the same closing prices and regime results, with no extra precomputed dataset. Node 24, TypeScript, Next.js and Recharts; no trading signals, prepared strategies or calculation editor.

## Run locally

```sh
git clone https://github.com/stefanrossmeier/market-regime.git
cd market-regime
npm ci
npm run data:download
npm run build
npm start
```

The download command creates a separate sibling `market-regime-data` local Git workspace and fetches fresh provider inputs. It does not clone the owner’s private data repo or require access to it. `npm run update` performs the same fresh-download pipeline; normal refreshes never require the historical prototype archive.

Open [127.0.0.1:3000](http://127.0.0.1:3000). `./scripts/start.sh` handles first-run download and build; `PORT=3100 ./scripts/start.sh` selects another port. For development: `npm run dev`. The app binds to loopback and mutation endpoints reject cross-origin requests.

Click **Refresh data** or run `npm run update` to retrieve fresh history. Only Yahoo Finance `^GSPC` unadjusted price-index closes and `^VIX` closes are downloaded. Both are required; there is no synthetic or alternative-index fallback. A failed refresh retains the last published snapshot and exposes the fetch error separately from market staleness. No new scheduler is installed: call the update command after 18:00 New York time using your existing scheduler if automatic updates are wanted.

## Model

The proposed baseline is implemented from the [supplied specification](docs/stock-market-regime-specification.md). The six stable states are Stable bull, Volatile bull, Quiet sideways, Choppy market, Slow bear and Volatile bear (IDs 1–6). They describe market conditions, not Buy/Sell instructions or probabilities.

- Trend: 21 / 63 / 126-session volatility-adjusted log momentum, weighted 20 / 50 / 30%, normalized with `100 * tanh(momentum)`.
- Volatility: 21-session sample realized volatility, annualized using 252 sessions, and VIX. Each is ranked against its own 756 preceding values with exact empirical midranks. Blend: 40% realized / 60% implied.
- Both raw scores get recursive span-5 EMA initialized from the first fully valid pair. Trend initializes at ±25; enters at ±30 and exits at ±20, with direct reversals. High volatility initializes at 70, enters at 75 and exits at 65.
- Full default warm-up is **778 consecutive aligned closes**. Missing inputs remain unavailable, never neutral or forward-filled. Gaps reset continuous state and require full valid windows before reinitialization. Repairs and configuration changes replay history deterministically.

All parameters are validated in [config/regime.json](config/regime.json). A config hash and model version accompany every result. Span 1 disables smoothing; `hysteresis: false` uses instantaneous thresholds each session. The UI shows effective states and instantaneous descriptions explicitly because hysteresis can make them differ.

## Medallion data

```text
../market-regime-data/data/        # separate local/private data checkout
  bronze/<run-id>/
    sp500.json, vix.json            # exact immutable provider responses
    manifest.json                  # URLs, retrieval times, SHA-256, exclusions
  silver/<run-id>/
    sessions.json, sessions.csv     # expected NYSE sessions, explicit missing closes
  gold/<run-id>/
    dashboard.json                 # daily results + status + diagnostics + provenance
    regimes.csv                    # tabular price / scores / state / metadata export
    chart-signals.json             # causal MACD / SMA50 recovery overlays
    state.json, config.json        # resumable state and exact config identity
    validation.json                # episodes, transitions, forward outcome statistics
    sensitivity.json               # fixed challenger variants, no fitting
    complete.json
  current.json                     # atomic pointer, published after all outputs exist
  update-status.json, update-output.log
```

Storage is configured by [config/storage.json](config/storage.json), defaulting to `../market-regime-data/data`. Instance overrides belong in ignored `config/storage.local.json`; `REGIME_STORAGE_CONFIG` can select a complete alternate config. Set `REGIME_DATA_DIR=/absolute/path` for standalone storage instead of a Git workspace. See [data checkout and reconstruction](docs/data-storage.md). Each update uses the existing exclusive process lock and atomic pointer publication. Old runs and inputs remain on disk; nothing automatically deletes them. Runtime data stays out of the application Git repository. The data checkout can be committed and backed up to a separate private remote; refreshes write its working tree and do not automatically commit or push it. Historical reference inputs, provider datasets, generated numerical reports and market-data screenshots are also ignored. See [data boundaries and sharing](docs/data-policy.md).

```sh
# No network: replay the current run's checksummed bronze inputs.
npm run rebuild
# Historical end-of-New-York-day cutoff (clamped to now if today).
npm run update -- --as-of 2020-12-31
# Run again without --as-of to return to the current session.
npm run update
```

Yahoo timestamps are converted to `America/New_York`. The regular-session calendar covers 1990 onward, including holidays, historic MLK / Juneteenth adoption and known exceptional full closures. Both series are considered final at **18:00 New York**, also on early-close days. This conservative policy avoids using intraday bars; it is not an independently verified provider publication timestamp. Non-equity-session VIX bars are excluded with recorded warnings. Missing expected sessions are not compressed out of return windows. Weekend / holiday gaps alone do not make results stale. The last valid classification retains its original scores, effective date and duration when stale.

Historical quotes are latest-vintage; exact original publication timestamps and first-release price corrections are unavailable. Review calendar exceptions when exchanges announce new closures. [NYSE calendar](https://www.nyse.com/markets/hours-calendars), [Cboe VIX methodology](https://cdn.cboe.com/api/global/us_indices/governance/VIX_Methodology.pdf).

## Validation and API

```sh
npm test
npm run typecheck
npm run build
```

Synthetic tests cover numerical formulas / boundaries, 778-close warm-up, session alignment, finalization, duplicate handling, gaps, full replay versus incremental updates, serialized restart, historical corrections, prefix causality, configuration rejection, lock behavior, offline checksums and failed-refresh preservation. See [validation methodology](docs/validation.md). Historical metrics remain in the local gold snapshots; no provider-derived results are bundled with the source.

`GET /api/dashboard` returns the full regime report; `GET /api/export` returns `regimes.csv`; `GET /api/status` reports update progress; `GET /api/runs` lists six-state snapshots; `POST /api/update` starts a local refresh. `RegimeEngine.push()` supports single-session processing and `snapshot()` serializable restart; changed or out-of-order sessions require replay. The update pipeline intentionally replays every refresh so historical provider corrections and config changes cannot reuse incompatible state.

## Migration and scope

Version 2 removes the monthly Buy / Neutral / Sell model, fixed calculations, editor, symbol / import controls and strategy / backtesting / turning-point pages and APIs. Earlier code definitions remain in Git history; old reports and input datasets are retained only in local archives and runtime snapshots. `GET /api/dashboard` now has schema `regime-v1`; legacy API consumers must use the new result contract. An old current pointer can be migrated without network using `npm run rebuild`; the startup script does this automatically. Old runtime files are preserved. Legacy `reference/` material is retained in the private data checkout, is excluded from the application Git history and is no longer a runtime dependency.

The app has one price chart, regime bands, preset/custom date ranges, per-session hover detail and a compact end-of-span reading. Two experimental recovery overlays are available on the main chart: bullish MACD signal-line crossovers (dashed amber) and price reclaiming SMA50 (dotted blue). Both are enabled by default and have independent visibility switches. They retain the researched reversal-context restriction and 22-session per-rule cooldown. These overlays do not change regime classification. Optional quote diagnostics, HMMs, parameter fitting and trade execution remain outside this version.

## Experimental early-warning research

The existing six-regime model remains unchanged. The user selected bullish MACD crossover and SMA50 reclaim for experimental display on the main chart despite neither passing all research criteria. Vertical lines mark every eligible occurrence, including false alarms and outcomes not yet known. Review [the separate research preview](http://127.0.0.1:3000/warning-preview) for other candidates, chronological results and false-alarm rates.

Main-chart markers update automatically with each normal data refresh and are saved as `gold/<run-id>/chart-signals.json`. `GET /api/signals` returns only the two selected causal signal types, without future-outcome labels. Older retained snapshots are supported without a network download or research rerun. Overlapping signals on the same session alternate their line colors; daily hover lists both. Availability remains after 18:00 New York, including early-close days.

Run `npm run research:warnings` against the current successful snapshot to reproduce the full research experiment. It writes an audit under the configured `data/gold/<run-id>/warning-research/` and an aggregate report in the data checkout’s `data/reports/` directory (or under `REGIME_DATA_DIR`); it never republishes `current.json` or changes regime results. After a normal data refresh, rerun the research command before using the preview. All candidate occurrences are shown, including failed and not-yet-matured warnings. No marker is filtered or colored using its future outcome.

The [frozen protocol](docs/warning-research-protocol.md) specifies 21 candidates, timing, fixed parameters, return / sustained-turn targets, split-boundary purging and validation-only selection. See [research methodology](docs/warning-research.md). Measured findings and machine-readable aggregate results remain local under the configured data directory. Classic patterns are explicit close-only adaptations; candlestick, volume and breadth rules need different data and are not claimed here. Historical data is latest-vintage; exact original publication vintages are unavailable.

## Monthly horizontal zones

The main chart includes an independent **Monthly zones** switch. Up to four non-record indigo areas plus the recorded high are selected from completed monthly candles. Criteria are additive: repeated tests, a remarkable price swing, or sufficient temporal dominance can qualify a zone; an ATH/record reference does not require multiple contacts. Fresh remarkable turns are labelled separately from three-contact zones.

Bands are continuous, begin five sessions before their first contact and remain open to the right. Rings show actual daily high/low contact prices, with stems to the close-only series. The lighter dashed lead-in is historical evidence; the solid band begins when the zone became known. Hover exposes wick, turn-confirmation and zone-known dates. No future observations are used to reconstruct an earlier end-date map.

Dominance is a time-domain isolation measure: how many months a high/low dominates before a same-or-more-extreme monthly point, separately left and right. Six observed months on each side can qualify a zone independently of contact count. The evidence table shows the measured reach, open boundaries, price excursion and reasons for qualification. These are geometric measures, not confidence probabilities.

A readout shows the nearest band above/below the selected quote and its percentage distance. Expand the table for exact contact dates and prices; older retired zones remain optional. Normal medallion updates save OHLC in silver and versioned zone snapshots in gold. `GET /api/zones` supports retained bronze without network. The regime detector and both vertical indicators are unchanged. See [the full refined method](docs/monthly-zones.md).
