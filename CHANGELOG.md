# Changelog

Changes are grouped by application release. The model version in configuration is a separate identifier. Dates are added when a release is actually published.

## 2.0.0 — unreleased

### Added

- One daily chart with six market regimes, preset/custom date ranges and linear/log scales.
- Independent switches for bullish MACD crossover, SMA50 reclaim and monthly zones.
- Continuous monthly areas, exact wick contacts, confirmation dates and temporal dominance.
- Historical landmark zones across the downloaded history, with no three-year expiry.
- Separate configurable local/private data checkout and seed-free reconstruction from fresh downloads.
- Setup, offline startup, diagnostics, publication checks, synthetic production smoke and source-release scripts.
- Quickstart, architecture/API/operations docs, contribution/security policies and Apache-2.0 licensing.

### Changed

- Application data contract is `regime-v1`; raw provider responses, aligned OHLC and derived artifacts follow the medallion layout.
- Local inputs, private prototype archives, generated results and screenshots are excluded from application history.
- Existing historical datasets remain private and are unnecessary for a new installation.

### Removed / migration

- Prepared calculation editor, symbol/import controls, old Buy/Neutral/Sell strategy model and backtesting/turning-point pages/APIs.
- Legacy consumers must migrate to the documented APIs. A retained legacy snapshot can be rebuilt offline from its bronze sources; old runtime files are retained.

See [release notes](docs/releases/v2.0.0.md). No published release is implied by this entry.
