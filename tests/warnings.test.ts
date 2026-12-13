import { test } from "node:test";
import assert from "node:assert/strict";
import { sessionsBetween, finalizedAt } from "../src/lib/calendar";
import {
  detectWarnings,
  rsiSeries,
  WARNING_RULES,
  type WarningEvent,
} from "../src/lib/warning-signals";
import {
  evaluateWarnings,
  forwardOutcome,
  periodOf,
} from "../src/lib/warning-evaluation";
import type {
  RegimeRow,
  RegimeResult,
  TrendState,
} from "../src/lib/regime-types";
const dates = sessionsBetween("2018-01-02", "2025-12-31");
function fixture(prices: number[], state: TrendState = "BEARISH"): RegimeRow[] {
  return prices.map((sp500, i) => ({
    date: dates[i],
    sp500,
    vix: 20,
    availableAt: finalizedAt(dates[i]),
    status: "OK",
    warnings: [],
    result: {
      modelVersion: "fixture",
      regime:
        state === "BULLISH"
          ? "STABLE_BULL"
          : state === "BEARISH"
            ? "SLOW_BEAR"
            : "QUIET_SIDEWAYS",
      trend: { state },
      volatility: { state: "NON_HIGH" },
    } as RegimeResult,
  }));
}
const event = (
  row: RegimeRow,
  index: number,
  id: WarningEvent["id"] = "rsi-up",
): WarningEvent => ({
  id,
  date: row.date,
  index,
  availableAt: row.availableAt,
  direction: "UP",
  regime: row.result!.regime,
  trend: row.result!.trend.state,
  inputs: {},
});
test("Wilder RSI warmup and flat / constant-direction fixtures", () => {
  assert.equal(rsiSeries(Array(14).fill(100)).at(-1), null);
  assert.equal(rsiSeries(Array(15).fill(100)).at(-1), 50);
  assert.equal(
    rsiSeries(Array.from({ length: 20 }, (_, i) => 100 + i)).at(-1),
    100,
  );
  assert.equal(
    rsiSeries(Array.from({ length: 20 }, (_, i) => 100 - i)).at(-1),
    0,
  );
});
test("all 21 fixed directional candidates have unique IDs", () => {
  assert.equal(WARNING_RULES.length, 21);
  assert.equal(new Set(WARNING_RULES.map((r) => r.id)).size, 21);
});
test("signal prefix is unchanged by appending or modifying future quotes", () => {
  const rows = fixture(
      Array.from(
        { length: 700 },
        (_, i) => 100 + Math.sin(i / 9) * 8 + i * 0.01,
      ),
      "NEUTRAL",
    ),
    prefix = detectWarnings(rows.slice(0, 500)),
    all = detectWarnings(rows);
  assert.deepEqual(
    all.filter((e) => e.index < 500),
    prefix,
  );
  const changed = structuredClone(rows);
  for (let i = 500; i < changed.length; i++) changed[i].sp500! *= 1.5;
  assert.deepEqual(
    detectWarnings(changed).filter((e) => e.index < 500),
    prefix,
  );
  for (const id of WARNING_RULES.map((r) => r.id)) {
    const events = all.filter((e) => e.id === id);
    for (let i = 1; i < events.length; i++)
      assert.ok(events[i].index - events[i - 1].index >= 22);
  }
});
test("quiet sideways warning distinguishes preceding bull from preceding bear", () => {
  const rows = fixture(
    Array.from({ length: 500 }, (_, i) => 100 + Math.sin(i / 12)),
    "BULLISH",
  );
  rows[250].result = {
    ...rows[250].result!,
    regime: "QUIET_SIDEWAYS",
    trend: { ...rows[250].result!.trend, state: "NEUTRAL" },
  };
  rows[349].result = {
    ...rows[349].result!,
    regime: "SLOW_BEAR",
    trend: { ...rows[349].result!.trend, state: "BEARISH" },
  };
  rows[350].result = {
    ...rows[350].result!,
    regime: "QUIET_SIDEWAYS",
    trend: { ...rows[350].result!.trend, state: "NEUTRAL" },
  };
  const events = detectWarnings(rows);
  assert.equal(events.find((e) => e.id === "quiet-after-bull")?.index, 250);
  assert.equal(events.find((e) => e.id === "quiet-after-bear")?.index, 350);
  assert.ok(
    events.every(
      (e) =>
        e.date === rows[e.index].date &&
        e.availableAt === rows[e.index].availableAt,
    ),
  );
});
test("double bottom marker waits for pivot confirmation and neckline breakout", () => {
  const prices = [
    ...Array(220).fill(100),
    99,
    97,
    95,
    93,
    91,
    90,
    91,
    92,
    94,
    97,
    100,
    103,
    105,
    104,
    102,
    100,
    97,
    94,
    92,
    91,
    90.5,
    91,
    92,
    94,
    98,
    102,
    106,
    108,
    109,
    110,
    111,
  ];
  const rows = fixture(prices),
    signal = detectWarnings(rows).find((e) => e.id === "double-bottom");
  assert.ok(signal);
  assert.equal(signal.index, 246);
  assert.equal(signal.pivotConfirmedAt, rows[243].date);
  assert.equal(signal.patternStartDate, rows[225].date);
  assert.equal(
    detectWarnings(rows.slice(0, 246)).some((e) => e.id === "double-bottom"),
    false,
  );
});
test("gaps cannot be compressed into pattern windows", () => {
  const rows = fixture(
    Array.from({ length: 500 }, (_, i) => 100 + Math.sin(i / 9) * 8),
    "NEUTRAL",
  );
  rows[350].sp500 = null;
  const events = detectWarnings(rows);
  assert.ok(events.every((e) => e.index < 350 || e.index >= 551));
});
test("forward return starts at next close and not at the generating quote", () => {
  const rows = fixture(Array(300).fill(100));
  rows[201].sp500 = 200;
  rows[222].sp500 = 220;
  const o = forwardOutcome(rows, 200, "UP")!;
  assert.ok(Math.abs(o.signedReturn - 0.1) < 1e-12);
  assert.equal(o.entryDate, rows[201].date);
  assert.equal(o.exitDate, rows[222].date);
});
test("sustained-turn target requires five sessions and excludes same-day classification", () => {
  const rows = fixture(Array(300).fill(100));
  for (let i = 210; i < 215; i++) rows[i].result!.trend.state = "BULLISH";
  assert.equal(forwardOutcome(rows, 200, "UP")!.leadSessions, 10);
  rows[214].result!.trend.state = "BEARISH";
  assert.equal(forwardOutcome(rows, 200, "UP")!.turnHit, false);
});
test("incomplete future labels, gaps, and chronological split crossings are excluded", () => {
  const rows = fixture(Array(300).fill(100));
  assert.equal(forwardOutcome(rows, 290, "UP"), null);
  rows[220].vix = null;
  assert.equal(forwardOutcome(rows, 200, "UP"), null);
  const dates2017 = sessionsBetween("2017-01-03", "2018-06-29"),
    cross = fixture(Array(dates2017.length).fill(100));
  cross.forEach((r, i) => (r.date = dates2017[i]));
  const index = cross.findIndex((r) => r.date === "2017-12-15");
  assert.equal(forwardOutcome(cross, index, "UP"), null);
  assert.equal(periodOf("2017-12-31"), "validation");
  assert.equal(periodOf("2018-01-01"), "test");
});
test("evaluation cannot promote a rule using only good later-test outcomes", () => {
  const rows = fixture(Array.from({ length: 500 }, (_, i) => 100 + i * 0.1)),
    events = [200, 250, 300, 350, 400].map((i) => event(rows[i], i)),
    report = evaluateWarnings(rows, events),
    rule = report.rules.find((r) => r.id === "rsi-up")!;
  assert.equal(rule.periods.find((p) => p.period === "test")!.hitRate, 1);
  assert.equal(rule.shortlisted, false);
  assert.equal(rule.promising, false);
  assert.equal(report.promising.length, 0);
  const before = JSON.stringify(detectWarnings(rows));
  evaluateWarnings(rows, events);
  assert.equal(JSON.stringify(detectWarnings(rows)), before);
});

test("head-and-shoulders variants wait for confirmed shoulders and neckline break", () => {
  const prices = [
    ...Array(220).fill(100),
    101,
    103,
    106,
    108,
    110,
    108,
    105,
    102,
    100,
    98,
    100,
    103,
    108,
    113,
    118,
    120,
    117,
    112,
    107,
    102,
    99,
    97,
    99,
    102,
    105,
    108,
    110,
    109,
    107,
    104,
    100,
    96,
    94,
    92,
    91,
  ];
  for (const inverse of [false, true]) {
    const rows = fixture(
        inverse ? prices.map((p) => 200 - p) : prices,
        inverse ? "BEARISH" : "BULLISH",
      ),
      id = inverse ? "inverse-head-shoulders" : "head-shoulders",
      signal = detectWarnings(rows).find((e) => e.id === id);
    assert.ok(signal);
    assert.equal(signal.index, 251);
    assert.equal(signal.pivotConfirmedAt, rows[249].date);
    assert.equal(
      detectWarnings(rows.slice(0, 251)).some((e) => e.id === id),
      false,
    );
  }
});
test("preview strips outcome labels and refuses a mismatched source snapshot", async (t) => {
  const fs = await import("node:fs/promises"),
    os = await import("node:os"),
    path = await import("node:path"),
    { atomicJson, sha256 } = await import("../src/lib/storage"),
    { readWarningPreview } = await import("../src/lib/warning-research-store");
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "warning-preview-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const rows = fixture(Array.from({ length: 300 }, (_, i) => 100 + i * 0.1)),
    sourceRunId = "fixture",
    evaluation = evaluateWarnings(rows, [event(rows[200], 200)]),
    report = {
      ...evaluation,
      sourceRunId,
      generatedAt: "2026-12-12T12:00:00Z",
      protocolHash: "fixture",
      sourceRowsHash: sha256(JSON.stringify(rows)),
    };
  await atomicJson(path.join(root, "current.json"), { runId: sourceRunId });
  await atomicJson(path.join(root, "gold", sourceRunId, "dashboard.json"), {
    schema: "regime-v1",
    runId: sourceRunId,
    rows,
    latest: null,
    warnings: [],
  });
  await atomicJson(
    path.join(root, "gold", sourceRunId, "warning-research", "report.json"),
    report,
  );
  const preview = await readWarningPreview(root);
  assert.equal(preview.events.length, 1);
  assert.equal("outcome" in preview.events[0], false);
  assert.equal("excludedReason" in preview.events[0], false);
  await atomicJson(
    path.join(root, "gold", sourceRunId, "warning-research", "report.json"),
    { ...report, sourceRowsHash: "changed" },
  );
  await assert.rejects(readWarningPreview(root), /does not match/);
});

test("main chart supports retained snapshots and keeps only the two selected causal rules", async (t) => {
  const { buildChartSignals, readChartSignals } =
      await import("../src/lib/chart-signals"),
    { atomicJson } = await import("../src/lib/storage"),
    fs = await import("node:fs/promises"),
    os = await import("node:os"),
    path = await import("node:path");
  const rows = fixture(
      Array.from(
        { length: 700 },
        (_, i) => 100 + Math.sin(i / 9) * 8 + i * 0.01,
      ),
      "NEUTRAL",
    ),
    report = { runId: "selected-fixture", rows };
  const signals = buildChartSignals(report);
  assert.deepEqual(
    new Set(signals.events.map((e) => e.id)),
    new Set(["macd-up", "sma50-up"]),
  );
  assert.ok(signals.events.every((e) => !("outcome" in e)));
  assert.deepEqual(
    signals.events.filter((e) => e.index < 500),
    buildChartSignals({ ...report, rows: rows.slice(0, 500) }).events,
  );
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "selected-signals-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await atomicJson(path.join(root, "current.json"), { runId: report.runId });
  const dashboard = path.join(root, "gold", report.runId, "dashboard.json");
  await atomicJson(dashboard, {
    ...report,
    schema: "regime-v1",
    latest: null,
    warnings: [],
  });
  assert.deepEqual(await readChartSignals(root), signals);
  await atomicJson(
    path.join(root, "gold", report.runId, "chart-signals.json"),
    signals,
  );
  assert.deepEqual(await readChartSignals(root), signals);
  const corrected = structuredClone(report);
  corrected.rows[600].sp500! *= 0.5;
  await atomicJson(dashboard, {
    ...corrected,
    schema: "regime-v1",
    latest: null,
    warnings: [],
  });
  const rebuilt = await readChartSignals(root);
  assert.notEqual(rebuilt.sourceRowsHash, signals.sourceRowsHash);
  assert.deepEqual(rebuilt, buildChartSignals(corrected));
});
