/** Deterministic decisions from known observations only. No target/evaluation imports. */
import type { Observation, ResearchEvent } from "./types";
import { valueAt } from "./silver";
import { COMBINATIONS, COMBINATION_RULES as R } from "./combination-config";
export type CombinationRow = {
  date: string;
  observationDate: string;
  price: number;
  features: Record<string, number | null>;
  inputDates: Record<string, string | null>;
  available: boolean;
};
export type CombinationSignals = {
  rules: typeof R;
  rows: CombinationRow[];
  events: ResearchEvent[];
  firstAvailable: string | null;
};
export function combinationSignals(
  series: Record<string, Observation[]>,
  asOf: string,
  commonStart: string,
): CombinationSignals {
  const prices = (series.sp500 || []).filter((p) => p.availableDate <= asOf),
    rows: CombinationRow[] = [],
    events: ResearchEvent[] = [];
  const history: Record<string, (number | null)[]> = {},
    counts: Record<string, { sell: number; buy: number }> = {},
    positions: Record<string, "Buy" | "Sell"> = {};
  const emitted = new Set<string>();
  const ids = [
    "gold",
    "spx_total_return",
    "ief",
    "tlt",
    "uup",
    "real_10y",
    "hy_oas",
    "vix",
    "vix3m",
    "rsp",
  ];
  const mean = (a: (number | null)[]) =>
    a.length && a.every((x) => x != null)
      ? a.reduce<number>((s, v) => s + v!, 0) / a.length
      : null;
  for (let i = 0; i < prices.length; i++) {
    const p = prices[i],
      date = p.availableDate,
      inputDates: Record<string, string | null> = {};
    const points = Object.fromEntries(
      ids.map((id) => [
        id,
        valueAt(
          series[id] || [],
          date,
          p.date,
          ["real_10y", "hy_oas", "vix3m"].includes(id) ? 14 : 10,
        ),
      ]),
    );
    for (const id of ids) inputDates[id] = points[id].sourceDate;
    const optionDate = points.vix3m.sourceDate,
      matched = optionDate
        ? valueAt(series.vix || [], date, optionDate, 10)
        : null;
    points.vix = {
      value: matched?.sourceDate === optionDate ? matched.value : null,
      sourceDate: matched?.sourceDate ?? null,
      age: matched?.age ?? null,
      status: matched?.status ?? "missing",
    };
    inputDates.vix = points.vix.sourceDate;
    const pair = (a: string, b: string) => {
      if (points[a].value == null || points[b].value == null) return null;
      const common = [points[a].sourceDate!, points[b].sourceDate!].sort()[0],
        av = valueAt(series[a] || [], date, common, 10),
        bv = valueAt(series[b] || [], date, common, 10);
      inputDates[a + "_" + b + "_matched"] =
        av.value != null && bv.value != null && av.sourceDate === bv.sourceDate
          ? av.sourceDate
          : null;
      return av.value == null ||
        bv.value == null ||
        av.sourceDate !== bv.sourceDate ||
        bv.value === 0
        ? null
        : av.value / bv.value;
    };
    for (const id of ids) (history[id] ||= []).push(points[id].value);
    (history.gold_spy ||= []).push(pair("gold", "spx_total_return"));
    (history.rsp_spy ||= []).push(pair("rsp", "spx_total_return"));
    const h = (id: string, lag = 0) => history[id]?.[i - lag] ?? null;
    const change = (id: string, n: number) =>
      h(id) == null || h(id, n) == null ? null : h(id)! - h(id, n)!;
    const ret = (id: string, n: number) =>
      h(id) == null || h(id, n) == null || h(id, n) === 0
        ? null
        : h(id)! / h(id, n)! - 1;
    const sma = (n: number, lag = 0) =>
      i - lag < n - 1
        ? null
        : mean(prices.slice(i - lag - n + 1, i - lag + 1).map((p) => p.value));
    const gma =
      i < R.goldAverage - 1
        ? null
        : mean(history.gold.slice(i - R.goldAverage + 1, i + 1));
    const f: Record<string, number | null> = {
      gold_ret20: ret("gold", 20),
      gold_relative20: ret("gold_spy", 20),
      gold_sma50: gma,
      gold_price: h("gold"),
      ief_ret20: ret("ief", 20),
      tlt_ret20: ret("tlt", 20),
      uup_ret20: ret("uup", 20),
      real_10y_change20: change("real_10y", 20),
      hy_change20: change("hy_oas", 20),
      hy_change5: change("hy_oas", 5),
      vix_ret5: ret("vix", 5),
      rsp_relative5: ret("rsp_spy", 5),
      vix_term:
        h("vix") == null || h("vix3m") == null || h("vix3m") === 0
          ? null
          : h("vix")! / h("vix3m")!,
      sma5: sma(5),
      sma10: sma(10),
      sma50: sma(50),
      sma200: sma(200),
      sma5_slope2:
        sma(5) == null || sma(5, 2) == null ? null : sma(5)! / sma(5, 2)! - 1,
      sma10_slope5:
        sma(10) == null || sma(10, 5) == null
          ? null
          : sma(10)! / sma(10, 5)! - 1,
      sma50_slope5:
        sma(50) == null || sma(50, 5) == null
          ? null
          : sma(50)! / sma(50, 5)! - 1,
    };
    const available = Object.values(f).every(
      (v) => v != null && Number.isFinite(v),
    );
    const gold = available && h("gold")! > gma! && f.gold_relative20! > 0;
    const stress =
      available && (f.hy_change20! >= R.creditStressPP || f.vix_term! > 1);
    const rates =
      available &&
      f.tlt_ret20! <= R.bondLoss &&
      f.real_10y_change20! >= R.realYieldRisePP;
    const dollar = available && f.uup_ret20! >= R.dollarGain;
    const blocks =
      Number(gold) + Number(stress) + Number(rates) + Number(dollar);
    const compound =
      available &&
      ((gold && stress) ||
        (f.ief_ret20! > 0 && f.vix_term! > 1) ||
        rates ||
        (dollar && stress));
    const relief =
      available &&
      (f.hy_change5! <= 0 || f.vix_ret5! < 0 || f.rsp_relative5! > 0);
    f.gold_block = available ? Number(gold) : null;
    f.stress_block = available ? Number(stress) : null;
    f.rates_block = available ? Number(rates) : null;
    f.dollar_block = available ? Number(dollar) : null;
    f.defensive_blocks = available ? blocks : null;
    if (date >= commonStart)
      rows.push({
        date,
        observationDate: p.date,
        price: p.value,
        features: f,
        inputDates,
        available,
      });
    for (const rule of COMBINATIONS) {
      const count = (counts[rule.id] ||= { sell: 0, buy: 0 });
      if (!available) {
        count.sell = 0;
        count.buy = 0;
        continue;
      }
      const below =
        p.value < f[`sma${rule.exit}`]! && f[`sma${rule.exit}_slope5`]! < 0;
      const slowDefensive = p.value < f.sma200! && f.sma50! < f.sma200!;
      const evidence =
        rule.mode === "gold"
          ? gold
          : rule.mode === "stress"
            ? stress
            : rule.mode === "crossasset"
              ? compound
              : blocks >= (slowDefensive ? 1 : 2);
      const priceRecovery = p.value > f.sma5! && f.sma5_slope2! > 0;
      const buy =
        priceRecovery &&
        (rule.mode === "gold"
          ? f.gold_relative20! <= 0
          : rule.mode === "ensemble"
            ? relief && blocks <= 1
            : relief);
      const sell = !buy && below && evidence;
      count.buy = buy ? count.buy + 1 : 0;
      count.sell = sell ? count.sell + 1 : 0;
      const emit = (direction: "Buy" | "Sell", initial = false) => {
        if (date >= commonStart) {
          emitted.add(rule.id);
          events.push({
            rule: rule.id,
            label: rule.label,
            date,
            observationDate: p.date,
            direction,
            provisional: false,
            ...(initial ? { initial: true } : {}),
          });
        }
      };
      if (!positions[rule.id]) {
        positions[rule.id] = p.value >= f.sma200! ? "Buy" : "Sell";
        emit(positions[rule.id], true);
      }
      if (date >= commonStart && !emitted.has(rule.id))
        emit(positions[rule.id], true);
      if (count.sell >= rule.persistence && positions[rule.id] !== "Sell") {
        positions[rule.id] = "Sell";
        emit("Sell");
      } else if (
        count.buy >= rule.persistence &&
        positions[rule.id] !== "Buy"
      ) {
        positions[rule.id] = "Buy";
        emit("Buy");
      }
    }
  }
  return {
    rules: R,
    rows,
    events: events.sort(
      (a, b) => a.date.localeCompare(b.date) || a.rule.localeCompare(b.rule),
    ),
    firstAvailable: rows.find((r) => r.available)?.date ?? null,
  };
}
