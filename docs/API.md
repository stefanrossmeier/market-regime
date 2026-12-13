# Local API

The development and production scripts bind to `127.0.0.1`. These APIs are for the local dashboard, not a public data redistribution service. Responses can contain licensed/private input data; do not publish them without appropriate rights.

| Method/path          | Response or action                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------- |
| `GET /api/dashboard` | `regime-v1` report: source/config identity, rows, latest classification, quality and status |
| `GET /api/zones`     | Monthly zone configuration and causal snapshots, with daily contact evidence and dominance  |
| `GET /api/signals`   | Only the two selected causal marker types; no forward-outcome labels                        |
| `GET /api/warnings`  | Full research preview after the optional local research command has run                     |
| `GET /api/export`    | CSV regime export from the current gold snapshot                                            |
| `GET /api/status`    | Refresh process status and current pointer metadata                                         |
| `GET /api/runs`      | Retained six-state run inventory                                                            |
| `POST /api/update`   | Initialize configured storage if needed, then launch a detached local refresh               |

A refresh generally returns `202` after launch; an active update can return `409`. Invalid/local-origin checks return an error before a downloader is launched. The parent request does not perform the full pipeline. Poll status for completion; a failed refresh retains the last valid snapshot.

Read responses are not cached as immutable current data. Missing artifacts produce an error rather than fabricated values. Some older snapshots can reconstruct marker/zone artifacts from retained rows or checksummed bronze without network. The optional warning research is tied to a source/config identity and must be rerun when those inputs change.

These interfaces replaced the old editor/import/strategy APIs. See the TypeScript report types for exact fields; schemas are versioned but not claimed stable across future major releases. Application version 2.0.0 is separate from the regime model's configuration version.
