/** Descriptive full-history evaluation; never an input to a trading rule. */
import type { CombinationRow } from "./combinations";
import type { Observation } from "./types";
import type { TurnTarget } from "./turn-targets";
import { TARGET_PROTOCOL } from "./turn-targets";
export type FeatureContrast = {
  period: string;
  direction: "Buy" | "Sell";
  feature: string;
  label: string;
  insideN: number;
  outsideN: number;
  insideFrequency: number | null;
  outsideFrequency: number | null;
};
export function featureContrasts(
  rows: CombinationRow[],
  prices: Observation[],
  targets: TurnTarget[],
  buyDistance: number,
  start: string,
  periods: readonly { id: string; start: string; end: string }[],
): FeatureContrast[] {
  const flags = [
    {
      id: "gold",
      label: "Gold trend + relative strength",
      fn: (r: CombinationRow) => r.features.gold_block === 1,
    },
    {
      id: "stress",
      label: "Credit/options stress",
      fn: (r: CombinationRow) => r.features.stress_block === 1,
    },
    {
      id: "rates",
      label: "Long bonds falling + real yields rising",
      fn: (r: CombinationRow) => r.features.rates_block === 1,
    },
    {
      id: "dollar",
      label: "Dollar rising at least 1%",
      fn: (r: CombinationRow) => r.features.dollar_block === 1,
    },
    {
      id: "slow",
      label: "SMA50 below SMA200",
      fn: (r: CombinationRow) => r.features.sma50! < r.features.sma200!,
    },
    {
      id: "price10",
      label: "Price below SMA10",
      fn: (r: CombinationRow) => r.price < r.features.sma10!,
    },
    {
      id: "goldrelative",
      label: "Gold outperforming SPY · 20 sessions",
      fn: (r: CombinationRow) => r.features.gold_relative20! > 0,
    },
  ];
  const cutoff = prices.length - 1 - TARGET_PROTOCOL.orderMaturity,
    out: FeatureContrast[] = [];
  const frames = rows
    .filter((r) => r.available && r.date >= start)
    .map((r) => {
      let l = 0,
        h = prices.length;
      while (l < h) {
        const m = (l + h) >>> 1;
        if (prices[m].date < r.date) l = m + 1;
        else h = m;
      }
      return { r, index: l };
    })
    .filter((x) => x.index <= cutoff);
  for (const period of periods)
    for (const direction of ["Buy", "Sell"] as const) {
      const t = targets.filter(
          (t) => t.direction === direction && t.scorable && t.date >= start,
        ),
        session = frames
          .filter((x) => x.r.date >= period.start && x.r.date < period.end)
          .map((x) => ({
            ...x,
            near: t.some(
              (t) =>
                x.index >= t.regionStartIndex &&
                x.index <= t.regionEndIndex &&
                Math.abs(prices[x.index].value / t.price - 1) <=
                  (direction === "Sell"
                    ? TARGET_PROTOCOL.sellDistance
                    : buyDistance),
            ),
          }));
      const inside = session.filter((s) => s.near),
        outside = session.filter((s) => !s.near);
      for (const flag of flags)
        out.push({
          period: period.id,
          direction,
          feature: flag.id,
          label: flag.label,
          insideN: inside.length,
          outsideN: outside.length,
          insideFrequency: inside.length
            ? inside.filter((x) => flag.fn(x.r)).length / inside.length
            : null,
          outsideFrequency: outside.length
            ? outside.filter((x) => flag.fn(x.r)).length / outside.length
            : null,
        });
    }
  return out;
}
