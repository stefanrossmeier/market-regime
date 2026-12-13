# Early-warning research

The six-state regime model remains separate from the experimental warning overlays. Bullish MACD crossover and SMA50 reclaim are available on the main chart as exploratory indicators; their presence does not establish predictive reliability.

## Reproduction

Run `npm run research:warnings` after a successful local data update. Detailed events and evaluation results stay under `gold/<run-id>/warning-research/`; the aggregate report stays under `reports/warning-research-results.json`, both inside the ignored configured data directory. The command never republishes `current.json` or changes regime classifications.

The public source contains no measured hit-rate table or provider-derived event archive. The fixed candidate definitions, chronological splits, timing rules, split-boundary purging and acceptance thresholds remain in [the research protocol](warning-research-protocol.md). No future outcome determines which historical warning markers are displayed.

## Timing and interpretation

Detection uses finalized current and preceding observations. Trailing and recursive calculations do not read future observations. A pivot is usable only after its confirming sessions exist; geometric patterns wait for confirmed extrema and neckline breaks. Recovery markers retain the documented reversal-context restriction and per-rule cooldown.

The marker API strips forward-outcome labels. Evaluation begins at the next session's close; future returns and sustained-turn labels are retrospective results, not detection inputs. All eligible warnings are shown, including failed and immature cases.

A high raw hit rate can reflect the prevailing market direction. Compare matched-context baselines, sample sizes, false alarms, chronological validation and later-test results before making any forecasting claim. Dependent windows, exploratory multiple comparisons and latest-vintage inputs limit conclusions.

[Lo, Mamaysky and Wang](https://www.nber.org/papers/w7613) motivate objective pattern definitions. [Sullivan, Timmermann and White](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=65140) discuss data-snooping from searching rule universes. These references do not validate this application's indicators.

MACD uses dashed amber vertical lines and SMA50 reclaim uses dotted blue lines. They have independent visibility switches. Simultaneous events remain visible and hover lists both. They do not alter the regime model.

See [data boundaries and sharing](data-policy.md) before publishing local charts or results.
