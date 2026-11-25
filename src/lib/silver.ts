import { addDays, ageDays, monthEnd, nextMonth } from "./dates";
import type {
  Observation,
  SeriesDef,
  Point,
  DailyRow,
  MonthlyRow,
} from "./types";
const missing = (): Point => ({
  value: null,
  sourceDate: null,
  age: null,
  status: "missing",
});
export function valueAt(
  observations: Observation[],
  cutoff: string,
  maxDate: string,
  maxAge: number,
): Point {
  let lo = 0,
    hi = observations.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (observations[mid].availableDate <= cutoff) lo = mid + 1;
    else hi = mid;
  }
  let i = lo - 1;
  while (i >= 0 && observations[i].date > maxDate) i--;
  if (i < 0) return missing();
  const row = observations[i],
    age = ageDays(row.date, cutoff);
  return {
    value: age > maxAge ? null : row.value,
    sourceDate: row.date,
    age,
    status: age > maxAge ? "stale" : "fresh",
  };
}
export function buildPanels(
  series: Record<string, Observation[]>,
  registry: SeriesDef[],
  asOf: string,
) {
  const firstDates = registry
    .filter((x) => x.core)
    .map((x) => {
      const first = series[x.id]?.[0];
      if (!first) throw new Error(`No core observations: ${x.id}`);
      return first.availableDate;
    });
  const commonStart = firstDates.sort().at(-1)!;
  if (commonStart > asOf)
    throw new Error("Core datasets do not overlap at the requested cutoff");
  const points = (cutoff: string, maxDate = cutoff) =>
    Object.fromEntries(
      registry.map((s) => [
        s.id,
        valueAt(series[s.id] || [], cutoff, maxDate, s.maxAge),
      ]),
    );
  const daily: DailyRow[] = [];
  for (let date = commonStart; date <= asOf; date = addDays(date, 1))
    daily.push({ date, values: points(date) });
  const monthly: MonthlyRow[] = [];
  for (
    let period = commonStart.slice(0, 7);
    period <= asOf.slice(0, 7);
    period = nextMonth(period).slice(0, 7)
  ) {
    const end = monthEnd(period),
      decision = nextMonth(period),
      complete = decision <= asOf,
      cutoff = complete ? decision : asOf;
    monthly.push({
      period,
      date: complete ? end : asOf,
      decisionDate: cutoff,
      complete,
      values: points(cutoff, complete ? end : asOf),
    });
  }
  return { commonStart, daily, monthly };
}
