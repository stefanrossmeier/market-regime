import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { updatePipeline, alignQuotes } from "../src/lib/pipeline";
import {
  readDashboard,
  acquireLock,
  jsonFile,
  runHistory,
} from "../src/lib/storage";
import { sessionsBetween } from "../src/lib/calendar";
import { DEFAULT_CONFIG } from "../src/lib/regime-config";
const config = {
  ...DEFAULT_CONFIG,
  trend: { ...DEFAULT_CONFIG.trend, lookbacks: [2, 3, 4] },
  volatility: {
    ...DEFAULT_CONFIG.volatility,
    realizedLookback: 2,
    percentileLookback: 5,
  },
};
const dates = sessionsBetween("2026-09-01", "2026-12-11");
const fixture = async (url: string) => {
  const symbol = decodeURIComponent(new URL(url).pathname.split("/").at(-1)!);
  return JSON.stringify({
    chart: {
      result: [
        {
          meta: { symbol, dataGranularity: "1d" },
          timestamp: dates.map((d) => Date.parse(d + "T14:30:00Z") / 1000),
          indicators: {
            quote: [
              {
                close: dates.map((_, i) =>
                  symbol === "^VIX"
                    ? 18 + Math.sin(i)
                    : 100 + i * 0.2 + Math.sin(i),
                ),
              },
            ],
          },
        },
      ],
    },
  });
};
test("medallion publication, offline replay, correction, locks, failure retention and checksums", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "regime-pipeline-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const cutoff = "2026-12-12T09:00:00Z",
    first = await updatePipeline({ root, cutoff, config, fetcher: fixture });
  assert.equal(first.status, "OK");
  assert.equal(first.eligibleSession, "2026-12-11");
  assert.equal(first.sources.length, 2);
  for (const [layer, file] of [
    ["bronze", "manifest.json"],
    ["silver", "sessions.csv"],
    ["silver", "sp500-ohlc.json"],
    ["silver", "sp500-monthly-ohlc.json"],
    ["gold", "monthly-zones.json"],
    ["gold", "state.json"],
    ["gold", "chart-signals.json"],
    ["gold", "validation.json"],
    ["gold", "sensitivity.json"],
    ["gold", "regimes.csv"],
  ])
    await fs.access(path.join(root, layer, first.runId, file));
  assert.equal((await readDashboard(root, cutoff)).runId, first.runId);
  const rebuilt = await updatePipeline({ root, cutoff, config, offline: true });
  assert.deepEqual(rebuilt.rows, first.rows);
  assert.equal(rebuilt.sources[0].sha256, first.sources[0].sha256);
  assert.equal((await runHistory(root)).length, 2);
  const before = await fs.readFile(path.join(root, "current.json"), "utf8");
  await assert.rejects(
    updatePipeline({
      root,
      cutoff,
      config,
      fetcher: async () => {
        throw new Error("provider unavailable");
      },
    }),
    /provider unavailable/,
  );
  assert.equal(
    await fs.readFile(path.join(root, "current.json"), "utf8"),
    before,
  );
  assert.equal(
    (await jsonFile<{ state: string }>(path.join(root, "update-status.json")))
      .state,
    "error",
  );
  const release = await acquireLock(root);
  await assert.rejects(
    updatePipeline({ root, cutoff, config, fetcher: fixture }),
    /already running/,
  );
  await release();
  const correction = await updatePipeline({
    root,
    cutoff,
    config,
    fetcher: async (u) => {
      const body = JSON.parse(await fixture(u));
      body.chart.result[0].indicators.quote[0].close[20] *= 2;
      return JSON.stringify(body);
    },
  });
  assert.deepEqual(correction.rows.slice(0, 20), first.rows.slice(0, 20));
  assert.notDeepEqual(correction.rows.slice(20), first.rows.slice(20));
  await fs.appendFile(
    path.join(root, "bronze", correction.runId, "sp500.json"),
    "corruption",
  );
  await assert.rejects(
    updatePipeline({ root, cutoff, config, offline: true }),
    /checksum mismatch/,
  );
});
test("alignment preserves missing expected sessions and ignores weekends", () => {
  const prices = [
      { date: "2026-12-10", value: 100 },
      { date: "2026-12-11", value: 101 },
    ],
    vix = [{ date: "2026-12-10", value: 20 }];
  const rows = alignQuotes(prices, vix, "2026-12-11");
  assert.equal(rows.length, 2);
  assert.equal(rows[1].vix, null);
});
test("finalization excludes current intraday quotes; stale retains exact last valid result", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "regime-stale-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const before = await updatePipeline({
    root,
    cutoff: "2026-12-11T20:00:00Z",
    config,
    fetcher: fixture,
  });
  assert.equal(before.eligibleSession, "2026-12-10");
  assert.equal(before.rows.at(-1)?.date, "2026-12-10");
  assert.equal(before.status, "OK");
  const stale = await updatePipeline({
    root,
    cutoff: "2026-12-12T09:00:00Z",
    config,
    fetcher: async (u) => {
      const body = JSON.parse(await fixture(u));
      body.chart.result[0].indicators.quote[0].close[dates.length - 1] = null;
      return JSON.stringify(body);
    },
  });
  assert.equal(stale.status, "STALE");
  assert.deepEqual(stale.latest, before.latest);
  assert.equal(stale.rows.at(-1)?.result, null);
  const dynamic = await readDashboard(root, "2026-12-14T23:30:00Z");
  assert.equal(dynamic.status, "STALE");
  assert.deepEqual(dynamic.latest, before.latest);
});
test("future as-of and malformed inputs are rejected", async () => {
  await assert.rejects(updatePipeline({ asOf: "2999-01-01" }), /through today/);
  await assert.rejects(updatePipeline({ cutoff: "not-a-date" }), /cutoff/);
});
