# Operations and scripts

See [QUICKSTART.md](../QUICKSTART.md) for the normal path. Scripts resolve paths from the application root, so wrappers can be invoked from another working directory.

| Script/command                        | Behavior                                                                                 |
| ------------------------------------- | ---------------------------------------------------------------------------------------- |
| `setup.sh`                            | Check Git/Node/npm; install locked dependencies; prepare initial data if missing         |
| `setup.sh --skip-data`                | Install dependencies only, for source work/CI                                            |
| `setup.sh --offline`                  | Require installed dependencies and a retained snapshot; no dependency/provider downloads |
| `start.sh [--offline]`                | Prepare/reuse data, build and run in the foreground on loopback                          |
| `update.sh [--as-of YYYY-MM-DD]`      | Fresh provider download and deterministic medallion publication                          |
| `npm run rebuild`                     | Verify retained bronze and rebuild offline                                               |
| `npm run data:init [-- --clone]`      | Local data Git initialization or explicit authorized private clone                       |
| `npm run data:prepare [-- --offline]` | Reuse valid current data, migrate a legacy snapshot offline, or perform a first download |
| `doctor.sh`                           | Report runtime/config paths, build presence, current snapshot and quality warnings       |
| `verify.sh`                           | Formatting, types, tests, publication audit, production build and synthetic HTTP smoke   |
| `release.sh [--draft]`                | Verified source archive/checksums locally; optional explicit GitHub draft preparation    |

The wrappers live under `scripts/`. For a fast restart of an existing build use `npm start`; `npm run dev` starts the development server. `PORT` on `start.sh` selects another port. Ctrl+C stops the foreground server. The scripts do not kill unrelated listeners or install background services.

## Updates, recovery and private persistence

Run a normal refresh after the conservative 18:00 New York finalization if current daily data is wanted. No scheduler is installed. If you already operate a scheduler, invoke the update wrapper from it; a process lock serializes updates. Network failure, checksum mismatch or incomplete source history is reported separately from market staleness. Repeated refreshes do not silently substitute another index or fill missing sessions.

Old immutable runs remain on disk. Investigate failures with `doctor.sh` and `update-status.json` / `update-output.log` in the configured data directory. Inspect a lock's owning process before intervening; do not delete live locks. Fix configuration/source availability and retry. There is no automatic data-retention deletion.

Source installation, verification and release packaging do not commit/push the private data working tree. Review and persist it separately as described in [storage](data-storage.md). Back up bronze, manifests and configuration identity if exact replay matters; fresh provider downloads can be revised.

## Verification boundaries

Unit tests and the smoke script use invented data. The smoke creates a temporary data root, builds chart artifacts, exercises offline preparation, starts a production server on a temporary loopback port, checks read APIs and rejects a cross-origin refresh. It stops that server and removes its temporary inputs. It does not use port 3000, the maintainer's checkout, GitHub credentials or provider requests.

`npm run audit:dependencies` is a separate live npm advisory query. The publication check scans current source and reachable history for data paths/common credential patterns and validates local documentation links; it is a useful guard, not a guarantee of legal or secret clearance. [Release instructions](RELEASING.md) describe what is packaged and what remains an explicit publishing action.
