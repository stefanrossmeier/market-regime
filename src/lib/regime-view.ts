/** Join states onto their actual knowledge dates; never join by month labels. */
import type { FeatureRow, ResearchEvent, State } from "./types";
export function monthlyAt(
  rows: FeatureRow[],
  date: string,
): FeatureRow | undefined {
  let l = 0,
    h = rows.length;
  while (l < h) {
    const m = (l + h) >>> 1;
    if (rows[m].decisionDate <= date) l = m + 1;
    else h = m;
  }
  return l ? rows[l - 1] : undefined;
}
export function presetAt(events: ResearchEvent[], rule: string, date: string) {
  return events.filter((e) => e.rule === rule && e.date <= date).at(-1);
}
export function regimeSpans(
  rows: { date: string; state: State; since: string | null }[],
) {
  const out: { start: number; end: number; state: State }[] = [];
  for (const r of rows) {
    if (!r.since) continue;
    const ts = Date.parse(r.date),
      last = out.at(-1);
    if (last && last.state === r.state) last.end = ts;
    else {
      if (last) last.end = ts;
      out.push({ start: ts, end: ts, state: r.state });
    }
  }
  return out;
}
