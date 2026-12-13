import {
  WARNING_RULES,
  WARNING_PROTOCOL,
  type WarningEvent,
  type WarningDirection,
} from "./warning-signals";
import type { RegimeRow } from "./regime-types";
import { sessionsBetween } from "./calendar";
export type Period = "development" | "validation" | "test";
export const periodOf = (date: string): Period =>
  date < WARNING_PROTOCOL.validationStart
    ? "development"
    : date < WARNING_PROTOCOL.testStart
      ? "validation"
      : "test";
const mean = (xs: number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b),
    i = Math.floor(s.length / 2);
  return s.length ? (s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2) : null;
};
const target = (direction: WarningDirection) =>
  direction === "UP" ? "BULLISH" : "BEARISH";
export function forwardOutcome(
  rows: RegimeRow[],
  index: number,
  direction: WarningDirection,
  horizon = 21,
  includeTurn = true,
) {
  const end = index + Math.max(horizon + 1, includeTurn ? 25 : 0),
    window = rows.slice(index, end + 1),
    row = rows[index];
  if (
    !row ||
    end >= rows.length ||
    periodOf(rows[end].date) !== periodOf(row.date) ||
    window.some((r) => !r.result || r.sp500 === null || r.vix === null) ||
    sessionsBetween(row.date, rows[end].date).length !== window.length
  )
    return null;
  const forwardReturn =
      rows[index + horizon + 1].sp500! / rows[index + 1].sp500! - 1,
    signedReturn = (direction === "UP" ? 1 : -1) * forwardReturn;
  let leadSessions: number | null = null;
  if (includeTurn)
    for (let lead = 1; lead <= 21; lead++) {
      if (
        rows
          .slice(index + lead, index + lead + 5)
          .every((r) => r.result?.trend.state === target(direction))
      ) {
        leadSessions = lead;
        break;
      }
    }
  return {
    hit: signedReturn > 0,
    signedReturn,
    forwardReturn,
    leadSessions,
    turnHit: leadSessions !== null,
    entryDate: rows[index + 1].date,
    exitDate: rows[index + horizon + 1].date,
  };
}
function bootstrapLift(
  events: { date: string; hit: boolean; baseline: number }[],
) {
  const groups = new Map<string, typeof events>();
  for (const e of events) {
    const key = e.date.slice(0, 4);
    groups.set(key, [...(groups.get(key) || []), e]);
  }
  const blocks = [...groups.values()];
  if (blocks.length < 5) return { years: blocks.length, low: null, high: null };
  let seed: number = WARNING_PROTOCOL.bootstrapSeed;
  const random = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
  const lifts: number[] = [];
  for (let b = 0; b < WARNING_PROTOCOL.bootstrapDraws; b++) {
    let sum = 0,
      n = 0;
    for (let j = 0; j < blocks.length; j++) {
      const group = blocks[Math.floor(random() * blocks.length)];
      for (const e of group) {
        sum += (e.hit ? 1 : 0) - e.baseline;
        n++;
      }
    }
    lifts.push(sum / n);
  }
  lifts.sort((a, b) => a - b);
  return {
    years: blocks.length,
    low: lifts[Math.floor(lifts.length * 0.025)],
    high: lifts[Math.floor(lifts.length * 0.975)],
  };
}
function passes(s: {
  n: number;
  hitRate: number | null;
  lift: number | null;
  meanSignedReturn: number | null;
  turnPrecision: number | null;
}) {
  return (
    s.n >= WARNING_PROTOCOL.minimumAlerts &&
    (s.hitRate ?? 0) >= WARNING_PROTOCOL.minimumHitRate &&
    (s.lift ?? -1) >= WARNING_PROTOCOL.minimumLift &&
    (s.meanSignedReturn ?? -1) > 0 &&
    (s.turnPrecision ?? 0) >= WARNING_PROTOCOL.minimumTurnPrecision
  );
}
export function evaluateWarnings(rows: RegimeRow[], events: WarningEvent[]) {
  const outcomes = new Map<
      string,
      NonNullable<ReturnType<typeof forwardOutcome>>
    >(),
    pools = new Map<string, number[]>(),
    unconditional = new Map<string, number[]>();
  const key = (date: string, regime: string, direction: string) =>
    `${date.slice(0, 4)}:${regime}:${direction}`;
  for (let i = 0; i < rows.length; i++)
    for (const direction of ["UP", "DOWN"] as const) {
      const r = rows[i];
      if (!r.result || r.result.trend.state === target(direction)) continue;
      const o = forwardOutcome(rows, i, direction);
      if (!o) continue;
      outcomes.set(`${i}:${direction}`, o);
      const context = key(r.date, r.result.regime, direction);
      pools.set(context, [...(pools.get(context) || []), o.hit ? 1 : 0]);
      const u = `${periodOf(r.date)}:${direction}`;
      unconditional.set(u, [...(unconditional.get(u) || []), o.hit ? 1 : 0]);
    }
  const audited = events.map((e) => {
    const o = outcomes.get(`${e.index}:${e.direction}`);
    return {
      ...e,
      outcome: o || null,
      excludedReason: o
        ? null
        : "Incomplete/gapped label window or chronological split boundary",
    };
  });
  const rules = WARNING_RULES.map((rule) => {
    const periods = (["development", "validation", "test"] as const).map(
      (period) => {
        const candidates = audited.filter(
            (e) => e.id === rule.id && periodOf(e.date) === period,
          ),
          matured = candidates.filter((e) => e.outcome);
        const paired = matured.map((e) => ({
          ...e,
          hit: e.outcome!.hit,
          baseline: mean(pools.get(key(e.date, e.regime, e.direction))!)!,
        }));
        const hitRate = mean(paired.map((e) => (e.hit ? 1 : 0))),
          baseline = mean(paired.map((e) => e.baseline));
        const confirmedOnsets = rows.flatMap((r, i) => {
          if (
            i < 21 ||
            periodOf(rows[i - 21].date) !== period ||
            rows.slice(i - 21, i).some((x) => !x.result) ||
            periodOf(r.date) !== period ||
            !r.result ||
            r.result.trend.state !== target(rule.direction) ||
            !rows[i - 1]?.result ||
            rows[i - 1].result!.trend.state === target(rule.direction) ||
            i + 4 >= rows.length ||
            periodOf(rows[i + 4].date) !== period
          )
            return [];
          if (
            !rows
              .slice(i, i + 5)
              .every((x) => x.result?.trend.state === target(rule.direction))
          )
            return [];
          return [i];
        });
        const covered = confirmedOnsets.filter((i) =>
          matured.some((e) => e.index < i && e.index >= i - 21),
        ).length;
        const horizons = [5, 21, 63].map((horizon) => {
          const samples = candidates.flatMap((e) => {
            const o = forwardOutcome(
              rows,
              e.index,
              e.direction,
              horizon,
              false,
            );
            return o ? [o] : [];
          });
          return {
            horizon,
            n: samples.length,
            hitRate: mean(samples.map((x) => (x.hit ? 1 : 0))),
            meanSignedReturn: mean(samples.map((x) => x.signedReturn)),
            medianSignedReturn: median(samples.map((x) => x.signedReturn)),
          };
        });
        return {
          period,
          rawAlerts: candidates.length,
          n: matured.length,
          purged: candidates.length - matured.length,
          hits: matured.filter((e) => e.outcome!.hit).length,
          misses: matured.filter((e) => !e.outcome!.hit).length,
          hitRate,
          matchedBaseline: baseline,
          unconditionalBaseline: mean(
            unconditional.get(`${period}:${rule.direction}`) || [],
          ),
          lift:
            hitRate === null || baseline === null ? null : hitRate - baseline,
          meanSignedReturn: mean(matured.map((e) => e.outcome!.signedReturn)),
          medianSignedReturn: median(
            matured.map((e) => e.outcome!.signedReturn),
          ),
          turnHits: matured.filter((e) => e.outcome!.turnHit).length,
          turnFalseAlarms: matured.filter((e) => !e.outcome!.turnHit).length,
          turnPrecision: mean(matured.map((e) => (e.outcome!.turnHit ? 1 : 0))),
          medianLeadSessions: median(
            matured.flatMap((e) =>
              e.outcome!.leadSessions === null ? [] : [e.outcome!.leadSessions],
            ),
          ),
          turnOnsets: confirmedOnsets.length,
          turnOnsetsWarned: covered,
          turnRecall: confirmedOnsets.length
            ? covered / confirmedOnsets.length
            : null,
          bootstrapLift95: bootstrapLift(paired),
          horizons,
        };
      },
    );
    const validation = periods.find((p) => p.period === "validation")!,
      test = periods.find((p) => p.period === "test")!,
      shortlisted = passes(validation);
    return {
      ...rule,
      shortlisted,
      promising:
        shortlisted && passes(test) && (test.bootstrapLift95.low ?? -1) > 0,
      periods,
    };
  });
  return {
    protocol: WARNING_PROTOCOL,
    candidateCount: WARNING_RULES.length,
    shortlisted: rules.filter((r) => r.shortlisted).map((r) => r.id),
    promising: rules.filter((r) => r.promising).map((r) => r.id),
    rules,
    events: audited,
    notes: [
      "No warning-specific test result was used to shortlist or tune rules; shortlisted uses validation only. The later sample is not pristine prospective data because aggregate regime history was previously inspected.",
      "Year-block bootstrap intervals are exploratory and not adjusted for 21 tested directional rules. Alerts across candidates and baseline windows remain dependent.",
      "Directional hits predict next-close-to-21-session-close sign, not necessarily a meaningful market turn. Sustained-turn precision and recall refer to the unchanged lagged regime model's direction.",
      "Calendar-year and six-regime matching is retrospective evaluation, never a detection feature. Exact original Yahoo publication vintages are unavailable.",
    ],
  };
}
