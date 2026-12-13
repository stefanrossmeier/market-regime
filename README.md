```text
  ███╗   ███╗ █████╗ ██████╗ ██╗  ██╗███████╗████████╗
  ████╗ ████║██╔══██╗██╔══██╗██║ ██╔╝██╔════╝╚══██╔══╝
  ██╔████╔██║███████║██████╔╝█████╔╝ █████╗     ██║
  ██║╚██╔╝██║██╔══██║██╔══██╗██╔═██╗ ██╔══╝     ██║
  ██║ ╚═╝ ██║██║  ██║██║  ██║██║  ██╗███████╗   ██║
  ╚═╝     ╚═╝╚═╝  ╚═╝╚═╝  ╚═╝╚═╝  ╚═╝╚══════╝   ╚═╝

  ██████╗ ███████╗ ██████╗ ██╗███╗   ███╗███████╗
  ██╔══██╗██╔════╝██╔════╝ ██║████╗ ████║██╔════╝
  ██████╔╝█████╗  ██║  ███╗██║██╔████╔██║█████╗
  ██╔══██╗██╔══╝  ██║   ██║██║██║╚██╔╝██║██╔══╝
  ██║  ██║███████╗╚██████╔╝██║██║ ╚═╝ ██║███████╗
  ╚═╝  ╚═╝╚══════╝ ╚═════╝ ╚═╝╚═╝     ╚═╝╚══════╝

       A local-first view of the market's changing conditions
       six regimes · monthly price zones · causal indicators
```

# Market Regime

Market Regime is a self-hosted dashboard for understanding the S&P 500's market environment. One chart combines daily prices, six trend/volatility regimes, monthly support/resistance areas and two experimental recovery indicators. Select a date range, switch between linear and logarithmic prices, and inspect the evidence behind each level.

**Status:** version 2.0.0 is prepared for release. The indicators are exploratory; this is a descriptive research tool, not investment advice or a proven trading system. The app does not execute trades.

## Start locally

Requirements: **Git, Node 24+ with npm, and Bash**. Node 24 is the recommended runtime; `.nvmrc` selects it. macOS and Linux are the primary environments; Windows users can use WSL2. Provider downloads require Internet access and applicable permission to use the data.

```sh
git clone https://github.com/stefanrossmeier/market-regime.git
cd market-regime
./scripts/setup.sh
./scripts/start.sh
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). Stop the foreground server with **Ctrl+C**. Setup installs locked dependencies, creates a separate local data workspace and downloads initial inputs only when needed. Startup reuses a retained snapshot. See [QUICKSTART.md](QUICKSTART.md) for offline operation, another port, refreshes and troubleshooting.

## What the chart shows

- **Six regimes:** stable bull, volatile bull, quiet sideways, choppy market, slow bear and volatile bear, with distinct background colors.
- **Three independent overlay switches:** bullish MACD crossover, SMA50 reclaim and monthly zones. Each can be hidden completely. All overlays work in linear and log scale.
- **Monthly zones:** actual daily wick contacts, repeated support/resistance tests, remarkable turns and dominance. High-dominance historical landmarks remain eligible across the downloaded history; there is no three-year age cutoff. The selected span determines which price areas are visible.
- **Inspectability:** contact dates, confirmation dates, left/right dominance, regime scores, source provenance and CSV export.
- **Causal history:** indicators use finalized current/past observations. Confirmed pivots wait for subsequent sessions; historical evidence before a zone became known is shown dashed, separately from its solid known-since band.

The default model uses trailing momentum, realized/implied volatility ranks, smoothing and hysteresis. Its 778-session warm-up, data gaps and latest-vintage source limitations are explicit. Read the [model](docs/model.md), [monthly-zone method](docs/monthly-zones.md) and [warning research](docs/warning-research.md) before interpreting the chart.

## Your data stays separate

```text
workspace/
  market-regime/             application, configuration, tests and docs
  market-regime-data/        separate local/private Git workspace
    data/bronze/            exact downloaded responses and checksums
    data/silver/            aligned sessions and actual OHLC
    data/gold/              regimes, zones, markers and evaluation
    data/current.json       atomic pointer to a completed snapshot
```

Every user can reconstruct the chart from their own downloads with `npm run data:download`. No private repository, seed dataset or precomputed history is required. An optional private data remote is cloned only with an explicit command. Fresh downloads can differ from earlier provider vintages; retained bronze supports exact offline replay.

See [storage and reconstruction](docs/data-storage.md) and [data rights](docs/data-policy.md). The Apache license covers this project's code and documentation; it does not license Yahoo, S&P, Cboe or other providers' data. A public deployment or redistribution needs its own rights review.

## Common commands

| Task                                              | Command                        |
| ------------------------------------------------- | ------------------------------ |
| First-run installation and data preparation       | `./scripts/setup.sh`           |
| Build and start on loopback                       | `./scripts/start.sh`           |
| Start without dependency/provider downloads       | `./scripts/start.sh --offline` |
| Fetch fresh inputs and regenerate artifacts       | `./scripts/update.sh`          |
| Replay retained bronze without network            | `npm run rebuild`              |
| Diagnose configuration and data status            | `./scripts/doctor.sh`          |
| Run format, types, tests and publication checks   | `npm run check`                |
| Also build and run the synthetic production smoke | `./scripts/verify.sh`          |
| Prepare a source release locally                  | `./scripts/release.sh`         |

No background scheduler is installed. Refreshes update the data working tree; committing and pushing that private checkout remain separate operator actions. [Operations](docs/OPERATIONS.md) explains the commands and failure behavior.

## Documentation and contributing

- [Quickstart](QUICKSTART.md) · [architecture](docs/ARCHITECTURE.md) · [API](docs/API.md)
- [Contributing](CONTRIBUTING.md) · [conduct](CODE_OF_CONDUCT.md) · [security policy](SECURITY.md) · [support](SUPPORT.md)
- [Changelog](CHANGELOG.md) · [release notes](docs/releases/v2.0.0.md) · [release process](docs/RELEASING.md)
- [License](LICENSE) · [notice](NOTICE) · [third-party notices](THIRD_PARTY_NOTICES.md)

Contributions should include synthetic tests, preserve the information-availability rules and keep provider data out of source history. The full verification command uses synthetic inputs and never needs the maintainer's data or credentials.
