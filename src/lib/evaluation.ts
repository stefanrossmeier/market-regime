/** Retrospective outcomes ONLY. This module never supplies features or signal decisions. */
import type { Observation, ResearchEvent, EvaluationRow } from "./types";
import { valueAt } from "./silver";
import { ageDays } from "./dates";
export const EVALUATION = {
  horizons: [21, 63, 126],
  primary: 63,
  split: "2015-01-01",
  roundTripCost: 0.001,
  minCount: 10,
} as const;
function indexAt(prices: Observation[], date: string) {
  let lo = 0,
    hi = prices.length;
  while (lo < hi) {
    const m = (lo + hi) >>> 1;
    if (prices[m].date < date) lo = m + 1;
    else hi = m;
  }
  return lo;
}
export function evaluateEvents(
  events: ResearchEvent[],
  benchmark: Observation[],
  cash: Observation[],
  asOf: string,
  roundTripCost: number = EVALUATION.roundTripCost,
): EvaluationRow[] {
  const prices = benchmark.filter((x) => x.availableDate <= asOf),
    results: EvaluationRow[] = [];
  const rules = [...new Map(events.map((e) => [e.rule, e.label])).entries()];
  for (const [rule, label] of rules)
    for (const direction of ["Buy", "Sell"] as const)
      for (const horizon of EVALUATION.horizons)
        for (const sample of ["earlier", "later"] as const) {
          let lastExit = -1,
            wins = 0,
            total = 0,
            n = 0,
            skippedOverlap = 0;
          for (const e of events.filter(
            (e) =>
              e.rule === rule &&
              e.direction === direction &&
              (sample === "earlier"
                ? e.date < EVALUATION.split
                : e.date >= EVALUATION.split),
          )) {
            const entry = indexAt(prices, e.date),
              exit = entry + horizon;
            if (exit >= prices.length) continue;
            if (entry <= lastExit) {
              skippedOverlap++;
              continue;
            }
            const rate = valueAt(cash, e.date, e.date, 14).value;
            if (rate == null) continue;
            const marketReturn = prices[exit].value / prices[entry].value - 1;
            const cashReturn =
              (1 + rate / 100) **
                (ageDays(prices[entry].date, prices[exit].date) / 365) -
              1;
            const edge =
              (direction === "Buy"
                ? marketReturn - cashReturn
                : cashReturn - marketReturn) - roundTripCost;
            n++;
            wins += Number(edge > 0);
            total += edge;
            lastExit = exit;
          }
          const winRate = n ? wins / n : null,
            meanEdge = n ? total / n : null;
          results.push({
            rule,
            label,
            direction,
            horizon,
            sample,
            n,
            wins,
            winRate,
            meanEdge,
            qualified:
              sample === "later" &&
              n >= EVALUATION.minCount &&
              winRate! > 0.5 &&
              meanEdge! > 0,
            skippedOverlap,
          });
        }
  return results;
}
export function benchmarkBaseRates(
  benchmark: Observation[],
  cash: Observation[],
  asOf: string,
  commonStart: string,
  roundTripCost: number = EVALUATION.roundTripCost,
) {
  const prices = benchmark.filter((p) => p.availableDate <= asOf);
  return EVALUATION.horizons.map((horizon) => {
    let wins = 0,
      n = 0;
    for (
      let i = indexAt(
        prices,
        EVALUATION.split > commonStart ? EVALUATION.split : commonStart,
      );
      i + horizon < prices.length;
      i += horizon + 1
    ) {
      const rate = valueAt(cash, prices[i].date, prices[i].date, 14).value;
      if (rate == null) continue;
      const market = prices[i + horizon].value / prices[i].value - 1,
        cashReturn =
          (1 + rate / 100) **
            (ageDays(prices[i].date, prices[i + horizon].date) / 365) -
          1;
      n++;
      wins += Number(market - cashReturn - roundTripCost > 0);
    }
    return { horizon, n, buyWinRate: n ? wins / n : null };
  });
}
