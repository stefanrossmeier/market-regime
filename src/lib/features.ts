import type {
  MonthlyRow,
  FeatureRow,
  Component,
  State,
  Transition,
  SeriesDef,
} from "./types";
import { RULES } from "./config";
export function mean(a: number[]) {
  return a.reduce((x, y) => x + y, 0) / a.length;
}
export function sampleStd(a: number[]) {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(
    a.reduce((sum, x) => sum + (x - m) ** 2, 0) / (a.length - 1),
  );
}
function window(
  values: (number | null)[],
  i: number,
  n: number,
): number[] | null {
  if (i < n - 1) return null;
  const a = values.slice(i - n + 1, i + 1);
  return a.every((x) => x !== null && Number.isFinite(x))
    ? (a as number[])
    : null;
}
function ratio(a: number | null | undefined, b: number | null | undefined) {
  return a == null || b == null || b === 0 ? null : a / b - 1;
}
function minus(a: number | null | undefined, b: number | null | undefined) {
  return a == null || b == null ? null : a - b;
}
function zscore(values: (number | null)[], i: number) {
  const w = window(values, i, 24);
  if (!w) return null;
  const sd = sampleStd(w);
  return sd === 0 ? 0 : (values[i]! - mean(w)) / sd;
}
const pct = (x: number | null, d = 1) =>
  x == null ? "unavailable" : `${(x * 100).toFixed(d)}%`;
const num = (x: number | null) => (x == null ? "unavailable" : x.toFixed(2));
export function evidence(
  f: Record<string, number | null>,
  row: MonthlyRow,
): Component[] {
  const val = (id: string) => row.values[id]?.value ?? null;
  const component = (
    id: string,
    label: string,
    required: (number | null)[],
    fn: () => number,
    explanation: string,
  ): Component => {
    const vote = required.every((x) => x != null && Number.isFinite(x))
        ? fn()
        : null,
      weight = RULES.weights[id as keyof typeof RULES.weights];
    return {
      id,
      label,
      vote,
      weight,
      contribution:
        vote == null ? null : Math.round(((100 * weight * vote) / 7) * 10) / 10,
      explanation:
        vote == null
          ? "Insufficient fresh observations or trailing history."
          : explanation,
    };
  };
  const vix = val("vix"),
    hy = val("hy_oas");
  return [
    component(
      "trend",
      "Price trend",
      [f.trend_distance, f.sma_slope_3m],
      () =>
        f.trend_distance! > 0 && f.sma_slope_3m! >= 0
          ? 1
          : f.trend_distance! < 0 && f.sma_slope_3m! <= 0
            ? -1
            : 0,
      `SPX vs SMA10 ${pct(f.trend_distance)}; 3M SMA slope ${pct(f.sma_slope_3m)}. Constructive when both rise; defensive when price and slope are below zero.`,
    ),
    component(
      "momentum",
      "Momentum",
      [f.mom_6m, f.mom_12m],
      () =>
        f.mom_6m! > 0 && f.mom_12m! > 0
          ? 1
          : f.mom_6m! < 0 && f.mom_12m! < 0
            ? -1
            : 0,
      `6M ${pct(f.mom_6m)} / 12M ${pct(f.mom_12m)}. Both positive: +1; both negative: -1.`,
    ),
    component(
      "relative",
      "Equities vs gold",
      [f.relative_gold_6m],
      () =>
        f.relative_gold_6m! > 0.02 ? 1 : f.relative_gold_6m! < -0.02 ? -1 : 0,
      `6M relative return ${pct(f.relative_gold_6m)}. Above +2%: +1; below -2%: -1.`,
    ),
    component(
      "volatility",
      "Volatility",
      [vix, f.vix_z_24m],
      () =>
        vix! >= 30 || f.vix_z_24m! >= 1
          ? -1
          : vix! < 20 && f.vix_z_24m! < 0.5
            ? 1
            : 0,
      `VIX ${num(vix)}; 24M z ${num(f.vix_z_24m)}. VIX ≥30 or z ≥1: -1; VIX <20 and z <0.5: +1.`,
    ),
    component(
      "credit",
      "Credit conditions",
      [hy, f.hy_oas_z_24m, f.hy_change_3m],
      () =>
        hy! >= 5 || f.hy_oas_z_24m! >= 1 || f.hy_change_3m! >= 0.75
          ? -1
          : hy! < 4 && f.hy_oas_z_24m! <= 0.5
            ? 1
            : 0,
      `HY ${num(hy)}%; z ${num(f.hy_oas_z_24m)}; 3M change ${num(f.hy_change_3m)}pp. HY ≥5%, z ≥1 or change ≥0.75pp: -1; HY <4% and z ≤0.5: +1.`,
    ),
    component(
      "rates",
      "Rates & curve",
      [f.term_spread_10y2y, f.spread_ff_2y],
      () =>
        f.term_spread_10y2y! < 0 || f.spread_ff_2y! > 0.75
          ? -1
          : f.term_spread_10y2y! >= 0 && f.spread_ff_2y! <= 0
            ? 1
            : 0,
      `10Y−2Y ${num(f.term_spread_10y2y)}pp; DFF−2Y ${num(f.spread_ff_2y)}pp. Inversion or policy gap >0.75pp: -1; noninverted curve and policy gap ≤0: +1.`,
    ),
  ];
}
export function calculateFeatures(
  rows: MonthlyRow[],
  registry: SeriesDef[] = [],
): FeatureRow[] {
  const series = (id: string) => rows.map((r) => r.values[id]?.value ?? null),
    price = series("sp500"),
    gold = series("gold"),
    vix = series("vix"),
    hy = series("hy_oas");
  const returns = price.map((p, i) => ratio(p, price[i - 1]));
  const smas = price.map((_, i) => {
    const w = window(price, i, 10);
    return w ? mean(w) : null;
  });
  return rows.map((row, i) => {
    const retWindow = window(returns, i, 6),
      retWindow3 = window(returns, i, 3),
      peakWindow = window(price, i, 12);
    const f: Record<string, number | null> = {
      ret_1m: returns[i],
      mom_3m: ratio(price[i], price[i - 3]),
      mom_6m: ratio(price[i], price[i - 6]),
      mom_12m: ratio(price[i], price[i - 12]),
      sma_10m: smas[i],
      trend_distance: ratio(price[i], smas[i]),
      sma_slope_3m: ratio(smas[i], smas[i - 3]),
      realized_vol_3m: retWindow3
        ? sampleStd(retWindow3) * Math.sqrt(12)
        : null,
      realized_vol_6m: retWindow ? sampleStd(retWindow) * Math.sqrt(12) : null,
      drawdown_12m:
        peakWindow && price[i] != null
          ? price[i]! / Math.max(...peakWindow) - 1
          : null,
      relative_gold_6m:
        price[i] != null &&
        gold[i] != null &&
        price[i - 6] != null &&
        gold[i - 6] != null
          ? ratio(price[i]! / gold[i]!, price[i - 6]! / gold[i - 6]!)
          : null,
      vix_z_24m: zscore(vix, i),
      hy_oas_z_24m: zscore(hy, i),
      hy_change_3m: minus(hy[i], hy[i - 3]),
      term_spread_10y2y: minus(
        row.values.yield_10y?.value,
        row.values.yield_2y?.value,
      ),
      term_spread_10y3m: minus(
        row.values.yield_10y?.value,
        row.values.yield_3m?.value,
      ),
      spread_ff_2y: minus(
        row.values.fed_funds?.value,
        row.values.yield_2y?.value,
      ),
      yield_2y_change_3m: minus(
        row.values.yield_2y?.value,
        rows[i - 3]?.values.yield_2y?.value,
      ),
      yield_10y_change_3m: minus(
        row.values.yield_10y?.value,
        rows[i - 3]?.values.yield_10y?.value,
      ),
    };
    for (const [id, p] of Object.entries(row.values))
      if (
        ["index", "usd"].includes(
          registry.find((s) => s.id === id)?.unit || "number",
        ) &&
        ![
          "sp500",
          "gold",
          "vix",
          "yield_2y",
          "yield_10y",
          "fed_funds",
          "hy_oas",
          "fed_funds_monthly",
          "spx_total_return",
        ].includes(id)
      )
        for (const n of [1, 6, 12])
          f[`${id}_ret_${n}m`] = ratio(p.value, rows[i - n]?.values[id]?.value);
    const components = evidence(f, row),
      available = components.every((c) => c.vote != null);
    const score = available
      ? Math.round(
          (components.reduce((s, c) => s + c.vote! * c.weight, 0) / 7) * 1000,
        ) / 10
      : null;
    return {
      ...row,
      features: f,
      components,
      score,
      candidateState:
        score == null
          ? null
          : score >= RULES.buyThreshold
            ? "Buy"
            : score <= RULES.sellThreshold
              ? "Sell"
              : "Neutral",
      confirmedState: "Neutral",
      confirmedSince: null,
      pendingState: null,
      pendingCount: 0,
      warning: null,
      changed: false,
      evidenceAvailable: available,
    };
  });
}
export function applyStates(input: FeatureRow[]): {
  rows: FeatureRow[];
  transitions: Transition[];
} {
  let confirmed: State = "Neutral",
    since: string | null = null,
    pending: State | null = null,
    count = 0;
  const transitions: Transition[] = [];
  const rows = input.map((r, i) => {
    const row = { ...r };
    row.changed = false;
    if (row.complete) {
      if (
        row.candidateState == null ||
        (row.candidateState === confirmed && since !== null)
      ) {
        pending = null;
        count = 0;
      } else {
        if (pending === row.candidateState) count++;
        else {
          pending = row.candidateState;
          count = 1;
        }
        if (count >= RULES.confirmationMonths) {
          const from = confirmed;
          confirmed = row.candidateState;
          since = row.decisionDate;
          row.changed = confirmed !== from;
          if (row.changed)
            transitions.push({
              date: since,
              period: row.period,
              from,
              to: confirmed,
              score: row.score!,
            });
          pending = null;
          count = 0;
        }
      }
    }
    row.confirmedState = confirmed;
    row.confirmedSince = since;
    row.pendingState = pending;
    row.pendingCount = count;
    if (row.candidateState == null)
      row.warning = "Evidence unavailable; no new confirmation";
    else if (row.candidateState !== confirmed)
      row.warning = `Watch for ${row.candidateState}`;
    else if (
      i > 0 &&
      input[i - 1].score != null &&
      Math.abs(row.score! - input[i - 1].score!) >= RULES.warningDelta
    )
      row.warning =
        row.score! > input[i - 1].score!
          ? "Evidence improving"
          : "Evidence deteriorating";
    else row.warning = null;
    return row;
  });
  return { rows, transitions };
}
