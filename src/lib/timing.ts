/** Causal daily decisions only. No outcome evaluator is imported here. */
import type { Observation, ResearchEvent } from "./types";
import { valueAt } from "./silver";

export const TIMING_RULES = {
  version: "daily-families-v1",
  relativeLong: 63,
  relativeShort: 21,
  creditWindow: 20,
  equalWeightWeak: -0.02,
  smallCapWeak: -0.03,
  rotationWeak: -0.02,
  equalWeightRecovery: 0.01,
  smallCapRecovery: 0.02,
  creditStressPP: 0.5,
  creditRecoveryPP: -0.25,
  persistenceWindow: 5,
  persistenceCount: 3,
  curveLookback: 252,
  candidates: [
    {
      id: "daily-early",
      label: "Early · SMA20 + one family",
      average: 20,
      sellFamilies: 1,
      buyFamilies: 1,
      curve: false,
    },
    {
      id: "daily-confirmed",
      label: "Confirmed · SMA50 + two families",
      average: 50,
      sellFamilies: 2,
      buyFamilies: 2,
      curve: false,
    },
    {
      id: "daily-curve",
      label: "Curve-aware · SMA50 + families",
      average: 50,
      sellFamilies: 2,
      buyFamilies: 2,
      curve: true,
    },
  ],
} as const;
export type TimingRow = {
  date: string;
  observationDate: string;
  price: number;
  features: Record<string, number | null>;
  stress: {
    equity: boolean | null;
    credit: boolean | null;
    options: boolean | null;
  };
  recovery: {
    equity: boolean | null;
    credit: boolean | null;
    options: boolean | null;
  };
  available: boolean;
  watch: boolean | null;
  inputDates: Record<string, string | null>;
};
export type TimingSignals = {
  rules: typeof TIMING_RULES;
  rows: TimingRow[];
  events: ResearchEvent[];
  firstAvailable: string | null;
};
const relative = (a: number | null, b: number | null) =>
  a == null || b == null || b === 0 ? null : a / b - 1;
const difference = (a: number | null, b: number | null) =>
  a == null || b == null ? null : a - b;
const average = (a: (number | null)[]) =>
  a.length && a.every((v) => v != null)
    ? a.reduce<number>((s, v) => s + v!, 0) / a.length
    : null;
const test = (values: (number | null)[], fn: () => boolean): boolean | null =>
  values.every((v) => v != null && Number.isFinite(v)) ? fn() : null;

export function dailyTiming(
  series: Record<string, Observation[]>,
  asOf: string,
  commonStart: string,
): TimingSignals {
  const prices = (series.sp500 || []).filter((p) => p.availableDate <= asOf);
  const rows: TimingRow[] = [],
    events: ResearchEvent[] = [];
  const histories: Record<string, (number | null)[]> = {};
  const sourceDates: Record<string, (string | null)[]> = {};
  const conditions: Record<string, (boolean | null)[]> = {};
  const active: Record<string, boolean> = {};
  for (let i = 0; i < prices.length; i++) {
    const p = prices[i],
      date = p.availableDate;
    const inputDates: Record<string, string | null> = {};
    const at = (id: string) => {
      const point = valueAt(
        series[id] || [],
        date,
        p.date,
        id.startsWith("yield") || id === "hy_oas" || id === "vix3m" ? 14 : 10,
      );
      inputDates[id] = point.sourceDate;
      return point.value;
    };
    for (const id of [
      "spx_total_return",
      "rsp",
      "iwm",
      "xly",
      "xlp",
      "xli",
      "xlu",
      "vix",
      "vix3m",
      "hy_oas",
      "yield_10y",
      "yield_3m",
    ])
      (histories[id] ||= []).push(at(id));
    // Publication lags differ. Use the same dated options quotes for the term ratio.
    const termDate = inputDates.vix3m;
    const matchedVix = termDate
      ? valueAt(series.vix || [], date, termDate, 10)
      : null;
    histories.vix[i] =
      matchedVix?.sourceDate === termDate ? (matchedVix?.value ?? null) : null;
    inputDates.vix = matchedVix?.sourceDate ?? null;
    for (const [id, sourceDate] of Object.entries(inputDates))
      (sourceDates[id] ||= []).push(sourceDate);
    const h = (id: string, lag = 0) => histories[id]?.[i - lag] ?? null;
    const rel = (a: string, b: string, n: number) => {
      if (
        sourceDates[a]?.[i] !== sourceDates[b]?.[i] ||
        sourceDates[a]?.[i - n] !== sourceDates[b]?.[i - n]
      )
        return null;
      const a0 = h(a),
        b0 = h(b),
        a1 = h(a, n),
        b1 = h(b, n);
      return a0 == null ||
        b0 == null ||
        a1 == null ||
        b1 == null ||
        b0 === 0 ||
        a1 === 0 ||
        b1 === 0
        ? null
        : a0 / b0 / (a1 / b1) - 1;
    };
    const sma = (n: number, lag = 0) =>
      i - lag < n - 1
        ? null
        : average(
            prices.slice(i - lag - n + 1, i - lag + 1).map((x) => x.value),
          );
    const vixMean = i < 19 ? null : average(histories.vix.slice(i - 19, i + 1));
    const f: Record<string, number | null> = {
      rsp_spy_63: rel("rsp", "spx_total_return", TIMING_RULES.relativeLong),
      iwm_spy_63: rel("iwm", "spx_total_return", TIMING_RULES.relativeLong),
      xly_xlp_21: rel("xly", "xlp", TIMING_RULES.relativeShort),
      xli_xlu_21: rel("xli", "xlu", TIMING_RULES.relativeShort),
      rsp_spy_21: rel("rsp", "spx_total_return", TIMING_RULES.relativeShort),
      iwm_spy_21: rel("iwm", "spx_total_return", TIMING_RULES.relativeShort),
      hy_change_20: difference(
        h("hy_oas"),
        h("hy_oas", TIMING_RULES.creditWindow),
      ),
      vix_term_ratio:
        h("vix") == null || h("vix3m") == null || h("vix3m") === 0
          ? null
          : h("vix")! / h("vix3m")!,
      vix: h("vix"),
      vix_sma20: vixMean,
      curve_10y3m_pp: difference(h("yield_10y"), h("yield_3m")),
      yield_10y: h("yield_10y"),
      yield_3m: h("yield_3m"),
      sma10: sma(10),
      sma20: sma(20),
      sma50: sma(50),
      sma200: sma(200),
      channel20_high:
        i < 20
          ? null
          : Math.max(...prices.slice(i - 20, i).map((p) => p.value)),
      channel55_high:
        i < 55
          ? null
          : Math.max(...prices.slice(i - 55, i).map((p) => p.value)),
      channel10_low:
        i < 10
          ? null
          : Math.min(...prices.slice(i - 10, i).map((p) => p.value)),
      channel20_low:
        i < 20
          ? null
          : Math.min(...prices.slice(i - 20, i).map((p) => p.value)),
      sma20_slope5: relative(sma(20), sma(20, 5)),
      sma50_slope5: relative(sma(50), sma(50, 5)),
      drawdown252:
        p.value /
          Math.max(
            ...prices.slice(Math.max(0, i - 251), i + 1).map((x) => x.value),
          ) -
        1,
    };
    const stress = {
      equity: test(
        [f.rsp_spy_63, f.iwm_spy_63, f.xly_xlp_21, f.xli_xlu_21],
        () =>
          (f.rsp_spy_63! <= TIMING_RULES.equalWeightWeak &&
            f.iwm_spy_63! <= TIMING_RULES.smallCapWeak) ||
          (f.xly_xlp_21! <= TIMING_RULES.rotationWeak &&
            f.xli_xlu_21! <= TIMING_RULES.rotationWeak),
      ),
      credit: test(
        [f.hy_change_20],
        () => f.hy_change_20! >= TIMING_RULES.creditStressPP,
      ),
      options: test([f.vix_term_ratio], () => f.vix_term_ratio! > 1),
    };
    const recovery = {
      equity: test(
        [f.rsp_spy_21, f.iwm_spy_21],
        () =>
          f.rsp_spy_21! >= TIMING_RULES.equalWeightRecovery ||
          f.iwm_spy_21! >= TIMING_RULES.smallCapRecovery,
      ),
      credit: test(
        [f.hy_change_20],
        () => f.hy_change_20! <= TIMING_RULES.creditRecoveryPP,
      ),
      options: test(
        [f.vix_term_ratio, f.vix, f.vix_sma20],
        () => f.vix_term_ratio! < 1 && f.vix! < f.vix_sma20!,
      ),
    };
    const available =
      [...Object.values(stress), ...Object.values(recovery)].every(
        (x) => x !== null,
      ) && f.curve_10y3m_pp !== null;
    const recentInversion =
      f.curve_10y3m_pp !== null &&
      (f.curve_10y3m_pp < 0 ||
        rows
          .slice(-251)
          .some(
            (r) =>
              r.features.curve_10y3m_pp != null &&
              r.features.curve_10y3m_pp < 0,
          ));
    f.curve_inverted_last252 =
      f.curve_10y3m_pp == null ? null : Number(recentInversion);
    const risk = Object.values(stress).filter(Boolean).length,
      improving = Object.values(recovery).filter(Boolean).length;
    const persist = (key: string, condition: boolean | null) => {
      const history = (conditions[key] ||= []);
      history.push(condition);
      const w = history.slice(-TIMING_RULES.persistenceWindow);
      // Missing/stale evidence breaks persistence; it is never treated as a neutral vote.
      return w.length === TIMING_RULES.persistenceWindow &&
        w.every((x) => x !== null)
        ? w.filter(Boolean).length >= TIMING_RULES.persistenceCount
        : null;
    };
    const watch = persist("watch", available ? risk >= 2 : null);
    const row: TimingRow = {
      date,
      observationDate: p.date,
      price: p.value,
      features: f,
      stress,
      recovery,
      available,
      watch,
      inputDates,
    };
    rows.push(row);
    for (const rule of TIMING_RULES.candidates) {
      const below =
        f[`sma${rule.average}`] != null &&
        p.value < f[`sma${rule.average}`]! &&
        f[`sma${rule.average}_slope5`] != null &&
        f[`sma${rule.average}_slope5`]! < 0;
      const buy =
        f.sma20 != null &&
        p.value > f.sma20 &&
        f.sma20_slope5 != null &&
        f.sma20_slope5 > 0 &&
        improving >= rule.buyFamilies;
      const sell =
        !buy &&
        below &&
        (risk >= rule.sellFamilies ||
          (rule.curve && recentInversion && risk >= 1));
      for (const direction of ["Sell", "Buy"] as const) {
        const key = rule.id + direction,
          qualified = persist(
            key,
            available ? (direction === "Sell" ? sell : buy) : null,
          );
        if (qualified && !active[key] && date >= commonStart)
          events.push({
            date,
            observationDate: p.date,
            rule: rule.id,
            label: rule.label,
            direction,
            provisional: false,
          });
        active[key] = qualified === true;
      }
    }
  }
  return {
    rules: TIMING_RULES,
    rows: rows.filter((r) => r.date >= commonStart),
    events,
    firstAvailable:
      rows.find((r) => r.available && r.date >= commonStart)?.date ?? null,
  };
}
