# Architecture

Next.js serves a client chart and local JSON/CSV APIs. A separate Node pipeline retrieves finalized inputs, aligns sessions and fully replays deterministic calculations. The browser does not download quotes directly or compute a different model.

```text
User-triggered download
        |
        v
Bronze: exact provider bytes + manifest/checksums
        |
        v
Silver: aligned equity sessions + daily/monthly OHLC
        |
        v
Gold: regimes + zones + markers + evaluation + completion marker
        |
        v
Atomic current pointer -> local APIs -> chart
```

All layers live in the separate configured data workspace. A process lock prevents concurrent updates; the pointer changes only after outputs are complete. Failed updates retain the last successful pointer. Offline rebuild verifies retained bronze checksums before recalculation. History corrections/config changes trigger full replay rather than reusing incompatible state.

The [regime model](model.md), [zone detector](monthly-zones.md) and [warning definitions](warning-research.md) are separate modules. Forecast outcome labels are evaluation outputs and never detection inputs. All information-availability claims depend on unchanged earlier inputs; latest-vintage provider corrections remain a limitation.

## Repository map

| Path                                               | Responsibility                                                  |
| -------------------------------------------------- | --------------------------------------------------------------- |
| `src/lib/pipeline.ts`, `sources.ts`, `calendar.ts` | Acquisition, finalization and medallion publication             |
| `src/lib/regime*.ts`                               | Regime configuration, replay, state and evaluation              |
| `src/lib/monthly-*.ts`                             | Actual OHLC, confirmed turns, dominance and chart geometry      |
| `src/lib/chart-signals.ts`, `warning-*.ts`         | Causal selected markers and separate exploratory evaluation     |
| `src/lib/storage*.ts`, `data-workspace.ts`         | Storage configuration and local/private checkout initialization |
| `src/components/observatory.tsx`                   | Date ranges, scales, independent overlays and evidence display  |
| `src/app/api/`                                     | Local read APIs and guarded refresh launcher                    |
| `scripts/`, `tests/`                               | Operator commands, synthetic tests and release verification     |

The [API](API.md) is local and unauthenticated. The [storage guide](data-storage.md) defines path/config precedence. The [security policy](../SECURITY.md) describes the deployment boundary.
