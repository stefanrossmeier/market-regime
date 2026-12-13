# Data boundaries and sharing

The repository contains source code, configuration, methods and synthetic tests. Provider datasets, private prototype archives, market-data screenshots and generated numerical results belong in the separate private data checkout or ignored local storage, outside the application repository.

## Local storage

- The separate `market-regime-data` checkout contains `data/` with bronze responses, silver observations, gold results, exports and research reports. It can be versioned in a private repository; it must not be published with the application. [Storage setup](data-storage.md) describes fresh downloads and optional authorized private cloning. `REGIME_DATA_DIR` can instead select standalone local storage.
- Legacy inputs and the prototype bundle live under `reference/` in the private data checkout. They are not required by the current runtime.
- `docs/local/`, `docs/screenshots/` and `docs/*-results.json` are ignored for local evidence.
- Common dataset and archive extensions are ignored as an additional safeguard. Do not force-add local inputs, backups or outputs.

Normal updates persist all market observations and derived results under the configured data root. The warning-research command writes both its event audit and aggregate report there. It does not write numerical reports into public documentation.

## Source rights

A public source-code repository does not grant rights to the market data it can process. The existing downloader targets Yahoo Finance's chart endpoint. Yahoo's [data-provider policy](https://help.yahoo.com/kb/SLN2310.html) prohibits redistribution, and its [terms](https://legal.yahoo.com/ie/en/yahoo/terms/otos/index.html) govern automated access. Users must establish appropriate authorization or adapt acquisition for a provider they are entitled to use. Local storage alone does not resolve acquisition restrictions.

Legacy ICE BofA observations available through FRED have their own [series-specific restrictions](https://fred.stlouisfed.org/series/BAMLH0A0HYM2). Access through a mirror or public download does not transfer publication rights.

Do not assume derived indicators, numerical tables, screenshots or a public dashboard are cleared for publication just because raw downloads are absent. Review the applicable data agreement and any required display, derived-data or redistribution permissions. Attribution is not a substitute for permission.

## Publication boundary

The history cleanup removes legacy input files, archived private Git history, historical reports and screenshots from versioned history. The local recovery archive remains inside `data/private-archive/` in the separate data checkout and is ignored by both repositories. Old external clones or GitHub caches of the application are separate copies; a history rewrite cannot erase them automatically.

Before sharing, review the actual staged files and reachable history, keep credentials out of Git, choose an explicit license for the project's own code, and preserve third-party notices when distributing dependencies. Original source and documentation are licensed under Apache-2.0; provider content and third-party dependencies retain their own terms. This document states the intended data boundary; it is not legal clearance for a particular data source or deployment.
