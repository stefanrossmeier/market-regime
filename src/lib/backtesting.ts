/** Retrospective evaluation ONLY. Never imported by the causal timing engine. */
import type { Observation, ResearchEvent } from "./types";
import { COMBINATIONS } from "./combination-config";
import { ALTERNATIVE_IDS } from "./strategies";
import type { TimingSignals } from "./timing";
import { valueAt } from "./silver";
import { ageDays } from "./dates";
import {
  eventRoundTrip,
  orderCost,
  type BacktestCosts,
} from "./backtest-config";

export const BACKTEST_PROTOCOL = {
  version: "timing-comparison-v3",
  split: "2015-01-01",
  horizons: [21, 63, 126],
  primary: 63,
  comparisonAlternatives: [
    ...ALTERNATIVE_IDS,
    ...COMBINATIONS.map((r) => r.id),
  ],
  baseRules: [
    "sma50d",
    "sma200d",
    "sma10m",
    "momentum12m",
    "daily-early",
    "daily-confirmed",
    "daily-curve",
  ],
} as const;
export type TimingOutcome = {
  rule: string;
  label: string;
  direction: "Buy" | "Sell";
  date: string;
  executionDate: string;
  exitDate: string;
  outcomeAvailableDate: string;
  horizon: number;
  sample: "design" | "later";
  edge: number;
  marketReturn: number;
  cashReturn: number;
  drawdownBefore: number;
  worstAfter: number;
  bestAfter: number;
  counted: boolean;
};
export type TimingScore = {
  rule: string;
  label: string;
  direction: "Buy" | "Sell";
  horizon: number;
  sample: "design" | "later";
  n: number;
  wins: number;
  winRate: number | null;
  meanEdge: number | null;
  meanDrawdownBefore: number | null;
  meanWorstAfter: number | null;
  meanBestAfter: number | null;
};
export type Portfolio = {
  rule: string;
  label: string;
  sample: "design" | "later";
  start: string;
  end: string;
  cagr: number;
  maxDrawdown: number;
  totalReturn: number;
  exposure: number;
  orders: number;
  costsPaid: number;
  terminalWealth: number;
  trades: {
    date: string;
    direction: "Buy" | "Sell";
    cost: number;
    price: number;
  }[];
  curve: { date: string; wealth: number }[];
};
export type TimingReport = TimingSignals & {
  protocol: typeof BACKTEST_PROTOCOL;
  costs: BacktestCosts;
  eventRoundTrip: number;
  outcomes: TimingOutcome[];
  scores: TimingScore[];
  portfolios: Portfolio[];
  comparisonStart: string | null;
  comparisonEnd: string | null;
};
const avg = (v: number[]) =>
  v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
function indexAt(prices: Observation[], date: string) {
  let l = 0,
    h = prices.length;
  while (l < h) {
    const m = (l + h) >>> 1;
    if (prices[m].date < date) l = m + 1;
    else h = m;
  }
  return l;
}
function thin(outcomes: TimingOutcome[]) {
  let last = "";
  return outcomes
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .filter((o) => {
      if (o.executionDate <= last) return false;
      last = o.exitDate;
      return true;
    });
}
export function timingOutcomes(
  events: ResearchEvent[],
  series: Record<string, Observation[]>,
  asOf: string,
  costs: BacktestCosts,
  start: string,
) {
  const prices = (series.spx_total_return || []).filter(
      (p) => p.availableDate <= asOf,
    ),
    out: TimingOutcome[] = [];
  const spx = (series.sp500 || []).filter((p) => p.availableDate <= asOf);
  for (const event of events.filter(
    (e) => !e.provisional && !e.initial && e.date >= start,
  )) {
    const entry = indexAt(prices, event.date);
    if (entry >= prices.length) continue;
    const rate = valueAt(
      series.fed_funds || [],
      event.date,
      event.date,
      14,
    ).value;
    if (rate == null) continue;
    // Only prices already available when the event was generated can describe its entry lag.
    let p = spx.length - 1;
    while (p >= 0 && spx[p].availableDate > event.date) p--;
    const trailing = spx.slice(Math.max(0, p - 251), p + 1),
      drawdownBefore =
        p < 0
          ? 0
          : spx[p].value / Math.max(...trailing.map((x) => x.value)) - 1;
    for (const horizon of BACKTEST_PROTOCOL.horizons) {
      const exit = entry + horizon;
      if (exit >= prices.length) continue;
      const marketReturn = prices[exit].value / prices[entry].value - 1,
        cashReturn =
          (1 + rate / 100) **
            (ageDays(prices[entry].date, prices[exit].date) / 365) -
          1,
        path = prices
          .slice(entry, exit + 1)
          .map((p) => p.value / prices[entry].value - 1);
      out.push({
        rule: event.rule,
        label: event.label,
        direction: event.direction,
        date: event.date,
        executionDate: prices[entry].date,
        exitDate: prices[exit].date,
        outcomeAvailableDate: prices[exit].availableDate,
        horizon,
        sample: event.date < BACKTEST_PROTOCOL.split ? "design" : "later",
        edge:
          (event.direction === "Buy"
            ? marketReturn - cashReturn
            : cashReturn - marketReturn) - eventRoundTrip(costs),
        marketReturn,
        cashReturn,
        drawdownBefore,
        worstAfter: Math.min(...path),
        bestAfter: Math.max(...path),
        counted: false,
      });
    }
  }
  for (const rule of new Set(out.map((o) => o.rule)))
    for (const direction of ["Buy", "Sell"] as const)
      for (const horizon of BACKTEST_PROTOCOL.horizons)
        for (const sample of ["design", "later"] as const)
          for (const o of thin(
            out.filter(
              (o) =>
                o.rule === rule &&
                o.direction === direction &&
                o.horizon === horizon &&
                o.sample === sample,
            ),
          ))
            o.counted = true;
  return out;
}
export function simulatePortfolio(
  rule: string,
  label: string,
  events: ResearchEvent[],
  series: Record<string, Observation[]>,
  asOf: string,
  start: string,
  end: string,
  sample: "design" | "later",
  costs: BacktestCosts,
): Portfolio | null {
  const prices = (series.spx_total_return || []).filter(
    (p) => p.date >= start && p.date < end && p.availableDate <= asOf,
  );
  if (prices.length < 2) return null;
  const signals = events
    .filter(
      (e) =>
        e.rule === rule && e.date >= start && e.date < end && !e.provisional,
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  let wealth = costs.initialCapital,
    peak = wealth,
    maxDrawdown = 0,
    invested = false,
    target =
      events
        .filter((e) => e.rule === rule && e.date < start && !e.provisional)
        .sort((a, b) => a.date.localeCompare(b.date))
        .at(-1)?.direction !== "Sell",
    cursor = 0,
    exposedDays = 0,
    totalDays = 0,
    costsPaid = 0;
  const trades: Portfolio["trades"] = [],
    curve: Portfolio["curve"] = [];
  for (let i = 0; i < prices.length; i++) {
    const p = prices[i];
    if (i > 0) {
      const prev = prices[i - 1],
        days = ageDays(prev.date, p.date);
      totalDays += days;
      if (invested) {
        wealth *= p.value / prev.value;
        exposedDays += days;
      } else {
        // Hold interval earns only a cash rate known at its beginning; missing cash invalidates this comparison.
        const rate = valueAt(
          series.fed_funds || [],
          prev.date,
          prev.date,
          14,
        ).value;
        if (rate == null) return null;
        wealth *= (1 + rate / 100) ** (days / 365);
      }
    }
    while (cursor < signals.length && signals[cursor].date <= p.date) {
      target = signals[cursor].direction === "Buy";
      cursor++;
    }
    // Decision executes at this close; it cannot earn the return that led into this close.
    if (target !== invested) {
      const fee = wealth * orderCost(costs, wealth);
      if (fee >= wealth)
        throw new Error("Order costs exhaust portfolio capital");
      wealth -= fee;
      costsPaid += fee;
      trades.push({
        date: p.date,
        direction: target ? "Buy" : "Sell",
        cost: fee,
        price: p.value,
      });
      invested = target;
    }
    peak = Math.max(peak, wealth);
    maxDrawdown = Math.min(maxDrawdown, wealth / peak - 1);
    curve.push({ date: p.date, wealth: wealth / costs.initialCapital });
  }
  const years = ageDays(prices[0].date, prices.at(-1)!.date) / 365.25;
  return {
    rule,
    label,
    sample,
    start: prices[0].date,
    end: prices.at(-1)!.date,
    cagr: (wealth / costs.initialCapital) ** (1 / years) - 1,
    maxDrawdown,
    totalReturn: wealth / costs.initialCapital - 1,
    exposure: exposedDays / totalDays,
    orders: trades.length,
    costsPaid,
    terminalWealth: wealth,
    trades,
    curve,
  };
}
export function buildTimingReport(
  timing: TimingSignals,
  events: ResearchEvent[],
  series: Record<string, Observation[]>,
  asOf: string,
  costs: BacktestCosts,
  extensionStart?: string | null,
): TimingReport {
  const start =
    timing.firstAvailable &&
    extensionStart &&
    extensionStart > timing.firstAvailable
      ? extensionStart
      : timing.firstAvailable;
  if (!start)
    return {
      ...timing,
      protocol: BACKTEST_PROTOCOL,
      costs,
      eventRoundTrip: eventRoundTrip(costs),
      outcomes: [],
      scores: [],
      portfolios: [],
      comparisonStart: null,
      comparisonEnd: null,
    };
  const pool = events.filter((e) =>
    (
      [
        ...BACKTEST_PROTOCOL.baseRules,
        ...BACKTEST_PROTOCOL.comparisonAlternatives,
      ] as readonly string[]
    ).includes(e.rule),
  );
  const outcomes = timingOutcomes(pool, series, asOf, costs, start);
  const allEvents = pool,
    allOutcomes = outcomes,
    scores: TimingScore[] = [];
  const rules = [...new Map(allEvents.map((e) => [e.rule, e.label])).entries()];
  for (const [rule, label] of rules)
    for (const direction of ["Buy", "Sell"] as const)
      for (const horizon of BACKTEST_PROTOCOL.horizons)
        for (const sample of ["design", "later"] as const) {
          const o = allOutcomes.filter(
            (o) =>
              o.rule === rule &&
              o.direction === direction &&
              o.horizon === horizon &&
              o.sample === sample &&
              o.counted,
          );
          scores.push({
            rule,
            label,
            direction,
            horizon,
            sample,
            n: o.length,
            wins: o.filter((x) => x.edge > 0).length,
            winRate: o.length
              ? o.filter((x) => x.edge > 0).length / o.length
              : null,
            meanEdge: avg(o.map((x) => x.edge)),
            meanDrawdownBefore: avg(o.map((x) => x.drawdownBefore)),
            meanWorstAfter: avg(o.map((x) => x.worstAfter)),
            meanBestAfter: avg(o.map((x) => x.bestAfter)),
          });
        }
  const portfolios: Portfolio[] = [];
  const definitions = [
    ...[
      ...BACKTEST_PROTOCOL.baseRules,
      ...BACKTEST_PROTOCOL.comparisonAlternatives,
    ]
      .filter(
        (rule) =>
          !rule.startsWith("turn-") || pool.some((e) => e.rule === rule),
      )
      .map((rule) => [rule, rules.find((r) => r[0] === rule)?.[1] || rule]),
    ["buy-hold", "Buy and hold SPY"],
  ];
  for (const [sample, from, to] of [
    ["design", start, BACKTEST_PROTOCOL.split],
    [
      "later",
      start > BACKTEST_PROTOCOL.split ? start : BACKTEST_PROTOCOL.split,
      "9999-12-31",
    ],
  ] as const)
    for (const [rule, label] of definitions) {
      const result = simulatePortfolio(
        rule,
        label,
        allEvents,
        series,
        asOf,
        from,
        to,
        sample,
        costs,
      );
      if (result) portfolios.push(result);
    }
  return {
    ...timing,
    events: allEvents,
    protocol: BACKTEST_PROTOCOL,
    costs,
    eventRoundTrip: eventRoundTrip(costs),
    outcomes: allOutcomes,
    scores,
    portfolios,
    comparisonStart: start,
    comparisonEnd: portfolios.at(-1)?.end || null,
  };
}
