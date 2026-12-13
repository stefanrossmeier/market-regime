import type { MonthlyBar, MonthlyDominance } from "./monthly-zone-types";
const ordinal = (period: string) =>
  Number(period.slice(0, 4)) * 12 + Number(period.slice(5));
// Temporal analogue of topographic isolation: distance to same-or-more-extreme
// monthly terrain. The right reach is only what has actually been observed.
export function monthlyDominance(
  months: MonthlyBar[],
  anchorPeriod: string,
  side: "ABOVE" | "BELOW",
  price: number,
): MonthlyDominance {
  const p = months.findIndex((month) => month.period === anchorPeriod);
  if (p < 0) throw new Error("Dominance anchor is missing");
  const scan = (step: -1 | 1) => {
    let count = 0,
      last = p,
      index = p + step;
    for (; index >= 0 && index < months.length; index += step) {
      const bar = months[index];
      if (
        !bar.valid ||
        Math.abs(ordinal(bar.period) - ordinal(months[last].period)) !== 1
      )
        return { count, last, boundary: "DATA_GAP" as const, barrier: null };
      if (side === "BELOW" ? bar.high >= price : bar.low <= price)
        return {
          count,
          last,
          boundary: "MORE_EXTREME" as const,
          barrier: bar.period,
        };
      count++;
      last = index;
    }
    return {
      count,
      last,
      boundary: step === -1 ? ("HISTORY_START" as const) : ("AS_OF" as const),
      barrier: null,
    };
  };
  const left = scan(-1),
    right = scan(1);
  return {
    leftMonths: left.count,
    rightMonths: right.count,
    radiusMonths: Math.min(left.count, right.count),
    spanMonths: left.count + 1 + right.count,
    spanStart: months[left.last].period,
    spanEnd: months[right.last].period,
    leftBoundary: left.boundary,
    rightBoundary: right.boundary,
    nearestMoreExtremeBefore: left.barrier,
    nearestMoreExtremeAfter: right.barrier,
    asOfSession: months.at(-1)!.session,
  };
}
