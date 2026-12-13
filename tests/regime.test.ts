import { test } from "node:test";
import assert from "node:assert/strict";
import {
  RegimeEngine,
  replayHistory,
  sampleStd,
  percentile,
  ema,
  rawFeatures,
  axisStates,
  mapRegime,
  trendDescription,
  volatilityCategory,
} from "../src/lib/regime";
import {
  DEFAULT_CONFIG,
  requiredPrices,
  validateConfig,
} from "../src/lib/regime-config";
import {
  sessionsBetween,
  latestEligibleSession,
  finalizedAt,
  isSession,
} from "../src/lib/calendar";
import { parseYahoo } from "../src/lib/sources";
import type { RegimeResult, Session } from "../src/lib/regime-types";
const close = (a: number, b: number, tolerance = 1e-9) =>
  assert.ok(Math.abs(a - b) < tolerance, `${a} != ${b}`);
const dates = sessionsBetween("2016-01-04", "2023-12-29");
const fixtures = (n = 850): Session[] =>
  dates
    .slice(0, n)
    .map((date, i) => ({
      date,
      sp500: 100 * Math.exp(i * 0.0004 + Math.sin(i * 0.27) * 0.017),
      vix: 18 + 7 * Math.sin(i / 23),
      availableAt: finalizedAt(date),
    }));
const prior = (
  trend: RegimeResult["trend"]["state"],
  volatility: RegimeResult["volatility"]["state"] = "NON_HIGH",
) =>
  ({
    trend: { state: trend },
    volatility: { state: volatility },
  }) as RegimeResult;
test("sample standard deviation uses ddof=1", () =>
  close(sampleStd([1, 2, 3]), 1));
test("midrank handles ties and exact lower / upper extremes", () => {
  close(percentile(20, [10, 20, 20, 40]), 50);
  close(percentile(1, [2, 3]), 0);
  close(percentile(4, [2, 3]), 100);
  close(percentile(2, [2, 2, 2]), 50);
});
test("weighted volatility, trend example, and recursive EMA", () => {
  close(0.4 * 20 + 0.6 * 35, 29);
  close(100 * Math.tanh(0.2 * 1 + 0.5 * 0.5 + 0.3 * 0), 42.189900525, 1e-8);
  close(ema(60, 30, 5), 40);
  close(ema(60, undefined, 5), 60);
  close(ema(60, 30, 1), 60);
});
test("flat and constant return paths are finite and saturate correctly", () => {
  for (const rate of [0, 0.001, -0.001]) {
    const history = fixtures(778).map((r, i) => ({
        ...r,
        sp500: 100 * Math.exp(rate * i),
        vix: 20,
      })),
      f = rawFeatures(history);
    close(f.trendRaw, rate === 0 ? 0 : rate > 0 ? 100 : -100);
    if (rate === 0) {
      close(f.realizedVolatilityPct, 0);
      assert.ok(Object.values(f.momentum).every((x) => x === 0));
    }
    assert.ok(Number.isFinite(f.volatilityRaw));
    assert.ok(f.warnings.length);
  }
});
test("n return intervals use exactly n+1 prices", () => {
  const rows = fixtures(778),
    f = rawFeatures(rows),
    n = 21,
    prices = rows.slice(-n - 1).map((x) => x.sp500!),
    rs = prices.slice(1).map((p, i) => Math.log(p / prices[i]));
  close(
    f.momentum[n],
    Math.log(prices.at(-1)! / prices[0]) / (sampleStd(rs) * Math.sqrt(n)),
  );
  close(f.realizedVolatilityPct, 100 * Math.sqrt(252) * sampleStd(rs));
});
test("instantaneous category boundaries are exact", () => {
  for (const [t, d, s] of [
    [-60, "BEARISH", "STRONG"],
    [-25, "BEARISH", "MODERATE"],
    [-24.99, "NEUTRAL", "WEAK"],
    [24.99, "NEUTRAL", "WEAK"],
    [25, "BULLISH", "MODERATE"],
    [60, "BULLISH", "STRONG"],
  ] as const)
    assert.deepEqual(trendDescription(t), {
      instantaneousDirection: d,
      strength: s,
    });
  for (const [v, category] of [
    [0, "LOW"],
    [24.99, "LOW"],
    [25, "NORMAL"],
    [69.99, "NORMAL"],
    [70, "HIGH"],
    [90, "EXTREME"],
    [100, "EXTREME"],
  ] as const)
    assert.equal(volatilityCategory(v), category);
});
test("all six state pairs have stable IDs", () => {
  for (const [i, t, v] of [
    [1, "BULLISH", "NON_HIGH"],
    [2, "BULLISH", "HIGH"],
    [3, "NEUTRAL", "NON_HIGH"],
    [4, "NEUTRAL", "HIGH"],
    [5, "BEARISH", "NON_HIGH"],
    [6, "BEARISH", "HIGH"],
  ] as const)
    assert.equal(mapRegime(t, v).id, i);
});
test("bullish and bearish hysteresis entries, retention, exits and direct reversals", () => {
  assert.equal(axisStates(30, 0, prior("NEUTRAL")).trend, "BULLISH");
  assert.equal(axisStates(-30, 0, prior("NEUTRAL")).trend, "BEARISH");
  for (const t of [25, 21])
    assert.equal(axisStates(t, 0, prior("BULLISH")).trend, "BULLISH");
  for (const t of [-25, -21])
    assert.equal(axisStates(t, 0, prior("BEARISH")).trend, "BEARISH");
  assert.equal(axisStates(20, 0, prior("BULLISH")).trend, "NEUTRAL");
  assert.equal(axisStates(-20, 0, prior("BEARISH")).trend, "NEUTRAL");
  assert.equal(axisStates(-30, 0, prior("BULLISH")).trend, "BEARISH");
  assert.equal(axisStates(30, 0, prior("BEARISH")).trend, "BULLISH");
});
test("volatility hysteresis and joint-axis transition sequence", () => {
  assert.equal(axisStates(0, 75, prior("NEUTRAL")).volatility, "HIGH");
  for (const v of [70, 66])
    assert.equal(axisStates(0, v, prior("NEUTRAL", "HIGH")).volatility, "HIGH");
  assert.equal(
    axisStates(0, 65, prior("NEUTRAL", "HIGH")).volatility,
    "NON_HIGH",
  );
  let p = prior("BULLISH");
  for (const [t, v, expected] of [
    [-30, 75, 6],
    [-25, 70, 6],
    [-20, 65, 3],
    [30, 75, 2],
  ] as const) {
    const axes = axisStates(t, v, p);
    assert.equal(mapRegime(axes.trend, axes.volatility).id, expected);
    p = prior(axes.trend, axes.volatility);
  }
});
test("initial and stateless thresholds", () => {
  assert.deepEqual(axisStates(25, 70, null), {
    trend: "BULLISH",
    volatility: "HIGH",
  });
  assert.deepEqual(axisStates(-25, 69.9, null), {
    trend: "BEARISH",
    volatility: "NON_HIGH",
  });
  assert.equal(
    axisStates(25, 70, prior("NEUTRAL"), {
      ...DEFAULT_CONFIG,
      hysteresis: false,
    }).trend,
    "BULLISH",
  );
});
test("warmup requires exactly 778 closes and initializes metadata", () => {
  assert.equal(requiredPrices(DEFAULT_CONFIG), 778);
  const { rows } = replayHistory(fixtures(779));
  assert.equal(rows[776].result, null);
  assert.equal(rows[776].status, "INSUFFICIENT_HISTORY");
  const first = rows[777].result!;
  assert.equal(first.regimeDurationSessions, 1);
  assert.equal(first.previousRegime, null);
  assert.equal(first.previousSessionRegime, null);
  assert.equal(first.regimeChanged, false);
  assert.equal(first.trend.score, first.trend.rawScore);
  assert.equal(
    rows[778].result!.regimeDurationSessions,
    rows[778].result!.regime === first.regime ? 2 : 1,
  );
});
test("regime metadata persists the most recent different regime", () => {
  const rows = replayHistory(fixtures(1400))
    .rows.filter((x) => x.result)
    .map((x) => x.result!);
  let lastDifferent: null | RegimeResult["regime"] = null;
  for (let i = 1; i < rows.length; i++) {
    const p = rows[i - 1],
      r = rows[i];
    if (r.regime !== p.regime) {
      lastDifferent = p.regime;
      assert.equal(r.regimeDurationSessions, 1);
      assert.equal(r.regimeStartDate, r.asOfSession);
      assert.equal(r.regimeChanged, true);
    } else {
      assert.equal(r.regimeDurationSessions, p.regimeDurationSessions + 1);
      assert.equal(r.regimeStartDate, p.regimeStartDate);
    }
    assert.equal(r.previousRegime, lastDifferent);
    assert.equal(r.previousSessionRegime, p.regime);
  }
  assert.ok(rows.some((x) => x.regimeChanged));
});
test("duplicate session, incremental replay and serialized restart agree", () => {
  const input = fixtures(820),
    batch = replayHistory(input),
    engine = new RegimeEngine();
  const first = input.slice(0, 790).map((x) => engine.push(x));
  const state = engine.snapshot();
  const duplicate = engine.push(input[789]);
  assert.deepEqual(duplicate, first.at(-1));
  assert.deepEqual(engine.snapshot(), state);
  const restored = new RegimeEngine(
      DEFAULT_CONFIG,
      JSON.parse(JSON.stringify(state)),
    ),
    remaining = input.slice(790).map((x) => restored.push(x));
  assert.deepEqual([...first, ...remaining], batch.rows);
  assert.deepEqual(restored.snapshot(), batch.state);
  assert.throws(() => engine.push({ ...input[789], sp500: 1 }), /replay/);
  assert.throws(() => engine.push(input[0]), /replay/);
  assert.throws(
    () => new RegimeEngine({ ...DEFAULT_CONFIG, emaSpan: 6 }, state),
    /configuration/,
  );
});
test("missing and invalid quotes reset state without fabricated values", () => {
  const input = fixtures(1600);
  input[790] = { ...input[790], vix: null };
  const rows = replayHistory(input).rows;
  assert.equal(rows[790].result, null);
  assert.equal(rows[790].status, "INVALID_DATA");
  assert.equal(rows[1567].result, null);
  assert.equal(rows[1568].result!.regimeDurationSessions, 1);
  assert.equal(rows[1568].result!.previousRegime, null);
  assert.ok(rows[1568].warnings.some((w) => w.includes("discontinuity")));
  for (const v of [NaN, Infinity, 0, -1]) {
    const e = new RegimeEngine();
    assert.equal(e.push({ ...input[0], sp500: v }).status, "INVALID_DATA");
  }
});
test("omitted expected session cannot compress return history", () => {
  const input = fixtures(800),
    engine = new RegimeEngine();
  input.slice(0, 790).forEach((x) => engine.push(x));
  const row = engine.push(input[791]);
  assert.equal(row.result, null);
  assert.equal(engine.snapshot().history.length, 1);
});
test("historical correction replays affected states; future append cannot alter prefix", () => {
  const input = fixtures(820),
    base = replayHistory(input),
    prefix = replayHistory(input.slice(0, 800));
  assert.deepEqual(base.rows.slice(0, 800), prefix.rows);
  const corrected = structuredClone(input);
  corrected[805].sp500! *= 0.5;
  const changed = replayHistory(corrected);
  assert.deepEqual(changed.rows.slice(0, 805), base.rows.slice(0, 805));
  assert.notDeepEqual(changed.rows.slice(805), base.rows.slice(805));
});
test("market calendar holidays, exceptional closures, DST, early closes, finalization and weekends", () => {
  for (const d of [
    "2026-12-25",
    "2026-11-26",
    "2026-07-03",
    "2025-01-09",
    "2022-06-20",
    "2001-09-11",
    "2012-10-29",
  ])
    assert.equal(isSession(d), false, d);
  assert.equal(isSession("2021-12-31"), true);
  assert.equal(isSession("2026-11-27"), true);
  assert.equal(latestEligibleSession("2026-11-27T18:30:00Z"), "2026-11-25"); // early close still waits for final-data policy
  assert.equal(latestEligibleSession("2026-11-27T23:00:00Z"), "2026-11-27");
  assert.equal(latestEligibleSession("2026-12-12T12:00:00Z"), "2026-12-11");
  assert.equal(latestEligibleSession("2026-06-01T21:59:00Z"), "2026-05-29");
  assert.equal(latestEligibleSession("2026-06-01T22:00:00Z"), "2026-06-01");
  assert.equal(finalizedAt("2026-06-01"), "2026-06-01T22:00:00.000Z");
  assert.equal(finalizedAt("2026-12-11"), "2026-12-11T23:00:00.000Z");
});
function payload(values: (number | null)[], times?: number[]) {
  return JSON.stringify({
    chart: {
      result: [
        {
          meta: { dataGranularity: "1d", symbol: "^GSPC" },
          timestamp:
            times ||
            values.map(() => Date.parse("2026-12-11T14:30:00Z") / 1000),
          indicators: { quote: [{ close: values }] },
        },
      ],
    },
  });
}
test("provider parses New York session dates, rejects malformed/conflicting data, leaves missing closes", () => {
  assert.equal(parseYahoo(payload([100, 100]), "^GSPC").length, 1);
  assert.throws(() => parseYahoo(payload([100, 101]), "^GSPC"), /Conflicting/);
  assert.throws(() => parseYahoo(payload([0]), "^GSPC"), /Invalid/);
  assert.throws(() => parseYahoo(payload([100]), "^VIX"), /symbol/);
  assert.equal(
    parseYahoo(
      payload([100], [Date.parse("2026-12-12T00:30:00Z") / 1000]),
      "^GSPC",
    )[0].date,
    "2026-12-11",
  );
  const warnings: string[] = [];
  assert.equal(
    parseYahoo(
      payload(
        [100, 101],
        [
          Date.parse("2026-12-11T14:30:00Z") / 1000,
          Date.parse("2026-12-25T14:30:00Z") / 1000,
        ],
      ),
      "^GSPC",
      warnings,
    ).length,
    1,
  );
  assert.equal(warnings.length, 1);
  assert.equal(parseYahoo(payload([100, null]), "^GSPC").length, 1);
  assert.equal(
    parseYahoo(
      payload(
        [100, null],
        [
          Date.parse("2026-12-11T14:30:00Z") / 1000,
          Date.parse("2026-12-25T14:30:00Z") / 1000,
        ],
      ),
      "^GSPC",
    ).length,
    1,
  );
});
test("invalid configuration is explicitly rejected; required history is dynamic", () => {
  const bad = [
    { emaSpan: 0 },
    { emaSpan: 1.5 },
    { annualizationSessions: 0 },
    { hysteresis: "yes" },
    { trend: { ...DEFAULT_CONFIG.trend, weights: [0.1, 0.1, 0.1] } },
    { trend: { ...DEFAULT_CONFIG.trend, epsilon: 0 } },
    { trend: { ...DEFAULT_CONFIG.trend, exitThreshold: 25 } },
    { trend: { ...DEFAULT_CONFIG.trend, strongThreshold: 29 } },
    { volatility: { ...DEFAULT_CONFIG.volatility, realizedLookback: 1 } },
    { volatility: { ...DEFAULT_CONFIG.volatility, entryThreshold: 70 } },
    { volatility: { ...DEFAULT_CONFIG.volatility, highBoundary: NaN } },
  ];
  for (const patch of bad)
    assert.throws(
      () =>
        validateConfig({
          ...DEFAULT_CONFIG,
          ...patch,
        } as typeof DEFAULT_CONFIG),
      /Invalid/,
    );
  const config = {
    ...DEFAULT_CONFIG,
    trend: { ...DEFAULT_CONFIG.trend, lookbacks: [2], weights: [1] },
    volatility: {
      ...DEFAULT_CONFIG.volatility,
      realizedLookback: 2,
      percentileLookback: 3,
    },
  };
  assert.equal(requiredPrices(validateConfig(config)), 6);
  assert.ok(replayHistory(fixtures(6), config).rows[5].result);
});
