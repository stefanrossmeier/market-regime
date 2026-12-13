# Quickstart

## 1. Install the prerequisites

Install Git and Node 24 or later with npm. Node 24 is recommended and recorded in `.nvmrc`; use your existing Node version manager if available. The wrappers require Bash. Use macOS, Linux or WSL2 on Windows.

## 2. Get the code and prepare data

```sh
git clone https://github.com/stefanrossmeier/market-regime.git
cd market-regime
./scripts/setup.sh
```

The script checks prerequisites, installs exact dependencies with `npm ci`, initializes a sibling `market-regime-data` local Git workspace and downloads initial S&P 500/VIX inputs if no snapshot exists. It generates regimes, monthly zones and both marker types. There is no private-data login, automatic Git commit or remote push. Downloads are your explicit action and remain subject to provider terms.

For source-only work or CI, use `./scripts/setup.sh --skip-data`. This installs npm dependencies but does not initialize or download market data.

## 3. Start the dashboard

```sh
./scripts/start.sh
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Keep the terminal open; **Ctrl+C** stops the server. It binds to loopback. Another port:

```sh
PORT=3100 ./scripts/start.sh
```

Choose a preset or custom date span. **Log scale** changes the price axis. The **MACD crossover**, **SMA50 reclaim** and **Monthly zones** switches independently hide/show those overlays in either scale. Choose **All** or a long custom range to include older high-dominance zones. Expand the monthly evidence table for contact dates and known-since information.

## Refresh, research and offline use

```sh
./scripts/update.sh
npm run research:warnings
./scripts/start.sh --offline
```

Refresh also works through the app's **Refresh data** button. `research:warnings` is optional and prepares the separate research preview; it does not change the regime model or which selected markers qualify.

Offline startup requires installed dependencies and a retained snapshot. It never installs dependencies or downloads provider inputs. `./scripts/setup.sh --offline` checks/reuses that same local setup and upgrades a legacy snapshot from retained bronze when necessary. Explicit replay:

```sh
npm run rebuild
```

To reconstruct a fresh snapshot at a historical cutoff:

```sh
./scripts/update.sh --as-of 2020-12-31
```

Run `./scripts/update.sh` again to return to the latest eligible session. A full normal update downloads both series from the configured acquisition code; it does not depend on archived private inputs.

## Configure a data location

The default is `../market-regime-data/data`, resolved from the app root. Use ignored `config/storage.local.json` for installation settings, `REGIME_STORAGE_CONFIG` for a complete alternate config, or `REGIME_DATA_DIR` for standalone storage. Set these consistently for setup, update and server commands. [Storage examples](docs/data-storage.md) include explicit private-checkout restoration; it is optional.

## Troubleshooting

| Symptom                                              | Action                                                                                                                      |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Missing Node/npm/Git or an old Node version          | Install the prerequisites, then rerun setup.                                                                                |
| Dependencies missing                                 | Run `./scripts/setup.sh --skip-data`.                                                                                       |
| No snapshot in offline mode                          | Run `npm run data:download` when authorized network access is available.                                                    |
| Download denied, rate limited or unavailable         | Check connectivity and provider access/terms, then retry later. The previous good snapshot is retained.                     |
| Backing directory is not empty or Git origin differs | Point storage config at the intended checkout or choose an empty path; initialization does not overwrite unrelated files.   |
| Port already in use                                  | Set another `PORT`; the scripts do not kill other servers.                                                                  |
| Insufficient history or stale data                   | Run `./scripts/doctor.sh`; inspect the configured directory and data-quality warnings. Warm-up requires 778 aligned closes. |
| Data appears different after a fresh download        | Providers may revise historical observations. Replay your retained bronze for the original version.                         |

Run `./scripts/doctor.sh` for paths, snapshot status and data-quality warnings. Do not delete locks while an update process is active. For development, run `npm run dev`; for complete local verification, run `./scripts/verify.sh`. See [support](SUPPORT.md) before attaching logs or screenshots containing private information or licensed data.
