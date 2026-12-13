# Separate data checkout and reconstruction

The application repository is `market-regime`. Your datasets live in a separate `market-regime-data` checkout; they are not a submodule or part of the application history. Public application clones never need credentials for the owner's private data repository.

## Layout

```text
workspace/
  market-regime/                  # application source and generic configuration
    config/storage.json
    config/storage.local.json     # optional ignored instance settings
  market-regime-data/             # local Git workspace; private remote optional
    data/
      bronze/<run-id>/            # exact fresh provider responses + checksums
      silver/<run-id>/            # aligned sessions and actual daily/monthly OHLC
      gold/<run-id>/              # regimes, zones, markers, validation and research
      reports/                   # aggregate research reports
      current.json               # atomic current-snapshot pointer
      private-archive/           # local recovery backups, ignored even here
    reference/                   # owner-only legacy evidence, not required to run
```

All default paths resolve relative to the application root, independent of the shell's working directory. `repositoryPath` locates the separate checkout; `dataSubdirectory` locates the medallion tree within it. Configured backing checkouts cannot be inside the application tree or contain it, and the data subdirectory cannot escape its checkout, including through existing symlinks.

## Reconstruct from your own fresh downloads

Prerequisites: Git, Node 24 or later, Internet access, and authorization to obtain the chosen provider's data.

```sh
git clone https://github.com/stefanrossmeier/market-regime.git
cd market-regime
npm ci
npm run data:download
npm run build
npm start
```

`data:download` initializes an empty sibling local Git workspace if needed, downloads S&P 500 daily OHLC/close and VIX daily closes directly from the configured Yahoo acquisition code, and generates bronze, silver and gold artifacts from scratch. Regimes, monthly zones and both chart marker types are included in the normal pipeline. There are no seeds, hidden private input files or required precomputed artifacts. A local Git identity or GitHub account is not needed for this initialization; there is no automatic commit or remote connection.

`npm run update` is the same pipeline. `./scripts/start.sh` initializes the workspace, downloads on first use, builds and starts the app. A first refresh through the app also initializes storage. No download is triggered merely by cloning the application, running tests, building it, or starting the production server with `npm start`.

For the optional full warning-research experiment, run `npm run research:warnings` after an update. Its event audit and aggregate report stay inside the configured data directory. No research outcome is needed to draw the two selected causal markers.

```sh
# Replay only from your retained bronze bytes; no network.
npm run rebuild
# Fresh downloads with an end-of-day historical cutoff.
npm run data:download -- --as-of 2020-12-31
```

A fresh download reconstructs results for the history currently supplied by the provider. It cannot reproduce earlier provider vintages or archived experiments byte-for-byte when the provider has revised or withdrawn observations. Exact replay is available from the checksummed bronze snapshots you retain. Provider outages, access restrictions and insufficient coverage surface as errors; a failed refresh preserves the last successful pointer.

## Restore an authorized private data checkout

Set `remoteUrl` in ignored `config/storage.local.json` (or use `REGIME_STORAGE_CONFIG`). For example, an authorized owner may configure:

```json
{
  "remoteUrl": "https://github.com/stefanrossmeier/market-regime-data.git"
}
```

Then, with Git authentication already set up:

```sh
npm run data:init -- --clone
npm run build
npm start
```

`--clone` is explicit and requires an empty destination or an existing matching checkout. Normal initialization never clones a configured remote automatically. Credentials stay in Git's credential mechanism, not in the application config. `data:init` without `--clone` makes a new local workspace with no remote, even if a remote URL is configured.

## Configuration and persistence

Precedence is: explicit `REGIME_DATA_DIR`; otherwise a complete file selected by `REGIME_STORAGE_CONFIG`; otherwise `config/storage.json` merged with optional `config/storage.local.json`. A complete storage file has the same schema as the committed default. `REGIME_DATA_DIR` skips Git initialization and uses a standalone directory, which the operator must keep outside public version control.

Refreshes and research runs write the separate data working tree. Review and commit/push it independently when desired:

```sh
git -C ../market-regime-data status
# Review files before staging; keep the backing remote private.
git -C ../market-regime-data add data reference
git -C ../market-regime-data commit -m "Retain local market snapshots"
git -C ../market-regime-data push
```

Generated logs, locks, process status, credentials and local recovery backups are excluded by the data workspace's own ignore rules. Old medallion snapshots remain available; there is no retention deletion. Keep this checkout private and observe the [data policy](data-policy.md). A separate private repo does not itself grant provider acquisition or redistribution rights.
