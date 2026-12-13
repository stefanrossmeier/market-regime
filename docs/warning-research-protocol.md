# Warning-signal research protocol v1

Frozen before inspecting signal outcomes, 12 December 2026. The existing six-state regime detector, its parameters and historical results remain unchanged. No production chart markers are enabled by this experiment.

## Inputs and clock

Use the current immutable bronze/silver/gold snapshot: daily S&P 500 price-index and VIX closes. All signal inputs must be available through the signal's session. Alerts become available at the same conservative 18:00 America/New_York finalization policy as the regime model. Pattern pivots are confirmed only after three subsequent sessions; markers must be placed at confirmation/breakout, never at the earlier pivot. Quote history is latest-vintage; exact original publication vintages are unavailable. This is a causal historical reconstruction, not original real-time evidence.

## Fixed candidate universe

No threshold grid search or fitted model. Evaluate both directions separately for eight families: RSI(14) recovery through 30 / retreat through 70; MACD(12,26,9) signal-line cross; close/SMA50 cross; SMA50/SMA200 golden/death cross; prior 20-session closing-channel breakout; reentry inside 20-session two-population-standard-deviation Bollinger bands; double bottom/top with three-session confirmed pivots and neckline break; head-and-shoulders/inverse head-and-shoulders with confirmed pivots and neckline break. Geometric definitions use the last alternating confirmed extrema, 10–126-session total pattern span, 3% shoulder/top/bottom tolerance and at least 3% prominence. Geometric candidates expire 63 sessions after the last pivot. These are explicit close-only adaptations, not claims to duplicate a vendor's published detector or conventional candlestick/volume confirmation.

Also evaluate five fixed regime warnings: bullish to neutral/non-high (quiet sideways), bearish to neutral/non-high (quiet recovery), bullish to neutral/high (choppy deterioration), bearish to neutral/high (choppy recovery), and stable bull to volatile bull (volatility escalation). Regime transitions describe only information already known that day. A quiet-sideways label alone is not assigned a universal bearish meaning.

Only reversal opportunities are eligible: UP warnings when the current trend is not BULLISH, DOWN warnings when it is not BEARISH. Suppress repeat alerts for the same candidate for 22 sessions. Keep all eligible occurrences in the audit; event thinning and qualification never inspect outcomes. No future-confirmed pivot or future-outcome result feeds detection.

## Chronological evaluation

Development: first valid regime session through 2009-12-31. Validation: 2010-01-01–2017-12-31. Later test: 2018-01-01–latest available finalized session. Although this project previously inspected aggregate regime history, warning-specific results in this later period are not used to select rules or thresholds. It is an observational later-period test, not pristine untouched prospective validation.

Primary horizon: 21 sessions. Primary directional hit = return from the next session's close to the close 21 sessions after that entry has the predicted sign. A zero return is not a hit. This intentionally does not credit the generating close or immediate next-close move. Report mean/median signed return, hits, misses and counts. Also report 5- and 63-session outcomes without choosing a winner by horizon.

Separate regime-change target: target direction first becomes dominant within 21 sessions after the warning and persists for at least 5 sessions. This measures the existing model's later label, not an independent economic ground truth. Report occurrence precision and conditional median lead time. A warning can be right about future return and wrong about an enduring regime turn. For sustained target onsets, report how many had at least one preceding alert within 21 sessions (recall); require 21 preceding valid sessions inside the same split, and do not count same-day alerts as early warnings. False alarms are defined explicitly per target.

Purge an event if its label window crosses a split boundary or lacks complete future data. Primary/turn statistics require through t+25; secondary return horizons have their own completeness counts. Never compress gaps. No overlapping primary return windows within one candidate after cooldown; signals across candidates remain dependent.

Compare primary hit rate to a baseline matched to the signal's calendar year AND all six current regimes, using all eligible reversal-opportunity days with complete labels. Weight baseline probabilities by the candidate's actual event contexts. This baseline is retrospective evaluation only, never a signal input. Report unconditional opportunity baseline too. Resample whole calendar years (2,000 deterministic bootstrap draws) for exploratory 95% lift intervals, preserving within-year dependence. Few years/events yield uncertain estimates; these are not multiple-testing-adjusted significance guarantees.

A rule is shortlisted solely from validation if it has at least 20 matured alerts, >=60% directional hits, >=8 percentage points lift above its context-matched baseline, positive mean signed return, and >=50% sustained-turn precision. Later-test results cannot add a rejected rule to the shortlist. A shortlisted rule is called promising only if the same count/hit/lift/mean/turn criteria hold in the later test and its exploratory year-bootstrap lift lower bound is >0. Review all 21 directional candidate results, including losers, and the number of tested rules. No accepted candidate is guaranteed; if none qualifies, say so and keep production markers off.

## Sources informing candidates and method

- Lo, Mamaysky & Wang (2000): https://www.nber.org/papers/w7613 — chart patterns can be defined systematically; this does not establish a universal hit rate.
- Sullivan, Timmermann & White: https://papers.ssrn.com/sol3/papers.cfm?abstract_id=65140 — searching trading-rule universes creates data-snooping risk.
- Fidelity chart-pattern material: https://www.fidelity.com/bin-public/060_www_fidelity_com/documents/learning-center/Idenitfying-Chart-Patterns.pdf — neckline-break confirmation for geometric patterns.
- StockCharts ChartSchool: https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-indicators — indicator conventions; exact definitions here take precedence.
- Cboe: https://www.cboe.com/insights/posts/what-the-vix-and-vix-1-d-indices-attempt-to-measure-and-how-they-differ/ — volatility expectations do not specify direction.
