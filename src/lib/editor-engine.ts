/** Trailing features and custom regimes only; target labels are not inputs. */
import type { Dashboard, Observation, ResearchEvent, State } from "./types";
import type { CombinationRow } from "./combinations";
import { monthlyAt } from "./regime-view";
import {
  references,
  traceRule,
  validateRecipe,
  type EditorRow,
  type FeatureInfo,
  type Recipe,
  type FeatureSpec,
} from "./rule-editor";
export function editorCatalog(
  d: Dashboard,
  cross: CombinationRow[],
): FeatureInfo[] {
  const cols = (
    prefix: string,
    rows: { features: Record<string, unknown> }[],
    group: string,
  ) =>
    [...new Set(rows.flatMap((r) => Object.keys(r.features)))].map((id) => ({
      id: `${prefix}.${id}`,
      label: id.replaceAll("_", " "),
      group,
      unit:
        (/ret|relative|mom|distance|slope|drawdown|vol_/.test(id) ||
          /^(rsp_spy_|iwm_spy_|xly_xlp_|xli_xlu_)/.test(id)) &&
        !/(ratio|curve)/.test(id)
          ? "fraction"
          : "number",
    }));
  return [
    {
      id: "price",
      label: "S&P 500 · known close",
      group: "Market",
      unit: "price",
    },
    {
      id: "monthly.score",
      label: "Monthly composite score",
      group: "Monthly · last available reading",
      unit: "points",
    },
    ...cols("daily", d.timing?.rows || [], "Daily features"),
    ...cols("cross", cross, "Cross-asset features"),
    ...cols("monthly", d.rows, "Monthly · last available reading"),
    ...d.registry.map((s) => ({
      id: `source.${s.id}`,
      label: `${s.label} · level`,
      group: "Source levels",
      unit: s.unit,
    })),
  ];
}
function inputSeries(key: string, all: string[]): string[] {
  const [group, f] = key.split(".");
  if (group === "daily") {
    if (/^(sma|channel|drawdown)/.test(f)) return ["sp500"];
    if (f.startsWith("rsp_spy")) return ["rsp", "spx_total_return"];
    if (f.startsWith("iwm_spy")) return ["iwm", "spx_total_return"];
    if (f.startsWith("xly_xlp")) return ["xly", "xlp"];
    if (f.startsWith("xli_xlu")) return ["xli", "xlu"];
    if (f.startsWith("hy_")) return ["hy_oas"];
    if (f === "vix_term_ratio") return ["vix", "vix3m"];
    if (f.startsWith("vix")) return ["vix"];
    if (f.startsWith("curve")) return ["yield_10y", "yield_3m"];
    if (f.startsWith("yield_")) return [f];
  }
  if (group === "cross") {
    if (f.endsWith("_block") || f === "defensive_blocks") return all;
    if (f.startsWith("sma")) return ["sp500"];
    if (f === "gold_relative20") return ["gold", "spx_total_return"];
    if (f === "rsp_relative5") return ["rsp", "spx_total_return"];
    if (f.startsWith("gold_")) return ["gold"];
    if (f.startsWith("ief_")) return ["ief"];
    if (f.startsWith("tlt_")) return ["tlt"];
    if (f.startsWith("uup_")) return ["uup"];
    if (f.startsWith("real_")) return ["real_10y"];
    if (f.startsWith("hy_")) return ["hy_oas"];
    if (f === "vix_term") return ["vix", "vix3m"];
    if (f.startsWith("vix_")) return ["vix"];
  }
  if (group === "monthly") {
    if (f === "score")
      return [
        "sp500",
        "gold",
        "vix",
        "hy_oas",
        "yield_10y",
        "yield_2y",
        "fed_funds",
      ];
    if (f === "relative_gold_6m") return ["sp500", "gold"];
    if (f.startsWith("vix")) return ["vix"];
    if (f.startsWith("hy_")) return ["hy_oas"];
    if (f === "term_spread_10y2y") return ["yield_10y", "yield_2y"];
    if (f === "term_spread_10y3m") return ["yield_10y", "yield_3m"];
    if (f === "spread_ff_2y") return ["fed_funds", "yield_2y"];
    if (f.startsWith("yield_2y")) return ["yield_2y"];
    if (f.startsWith("yield_10y")) return ["yield_10y"];
    const imported = all.find((id) => f.startsWith(id + "_ret_"));
    if (imported) return [imported];
    return ["sp500"];
  }
  return all;
}
function endIndex(a: Observation[], cutoff: string, maxDate: string) {
  let l = 0,
    h = a.length;
  while (l < h) {
    const m = (l + h) >>> 1;
    if (a[m].availableDate <= cutoff) l = m + 1;
    else h = m;
  }
  let i = l - 1;
  while (i >= 0 && a[i].date > maxDate) i--;
  return i;
}
export function evaluateRecipe(
  recipe: Recipe,
  d: Dashboard,
  series: Record<string, Observation[]>,
  cross: CombinationRow[],
  asOf = d.asOf,
) {
  const catalog = editorCatalog(d, cross);
  validateRecipe(
    recipe,
    catalog,
    d.registry.map((s) => s.id),
  );
  const cutoff = asOf < d.asOf ? asOf : d.asOf;
  const prices = (series.sp500 || []).filter(
    (p) => p.availableDate <= cutoff && p.availableDate >= d.commonStart,
  );
  const needed = [
    ...new Set([...references(recipe.buy), ...references(recipe.sell)]),
  ];
  const specs = new Map(recipe.features.map((f) => [f.id, f]));
  const daily = new Map(d.timing?.rows.map((r) => [r.date, r]) || []),
    cx = new Map(cross.map((r) => [r.date, r]));
  const definitions = new Map(d.registry.map((s) => [s.id, s]));
  const dateMaps = new Map(
    Object.entries(series).map(([id, a]) => [
      id,
      new Map(a.map((o) => [o.date, o])),
    ]),
  );
  const rows: EditorRow[] = [],
    events: ResearchEvent[] = [];
  let state: State = "Neutral",
    since: string | null = null,
    pendingState: State | null = null,
    pending = 0,
    previous: Record<string, number | null> = {},
    priorAllocation: boolean | null = null;
  for (const p of prices) {
    const sources: EditorRow["sources"] = {},
      values: EditorRow["values"] = {};
    let context = "";
    const record = (id: string, o: Observation | undefined) => {
      if (o)
        sources[`${context} / ${id}`] = {
          observed: o.date,
          available: o.availableDate,
        };
    };
    const available = (id: string) => {
      const a = series[id] || [],
        i = endIndex(a, p.availableDate, p.date),
        o = a[i],
        def = definitions.get(id);
      record(id, o);
      return {
        a,
        i,
        o:
          !o ||
          !def ||
          (Date.parse(p.availableDate) - Date.parse(o.date)) / 86400000 >
            def.maxAge
            ? undefined
            : o,
      };
    };
    const fromDates = (dates: Record<string, string | null>) => {
      for (const [id, date] of Object.entries(dates)) {
        if (!inputSeries(context, Object.keys(dates)).includes(id)) continue;
        if (!date || !dateMaps.has(id)) continue;
        const o = dateMaps.get(id)?.get(date);
        if (o && o.availableDate <= p.availableDate) record(id, o);
      }
    };
    const custom = (f: FeatureSpec): number | null => {
      const { a, i, o } = available(f.series);
      if (!o) return null;
      const n = f.window;
      if (["ratio", "spread", "relativeReturn"].includes(f.kind)) {
        const b = available(f.other!);
        if (!b.o) return null;
        const pairs: { a: Observation; b: Observation }[] = [];
        for (
          let j = i;
          j >= 0 && pairs.length < (f.kind === "relativeReturn" ? n + 1 : 1);
          j--
        ) {
          const other = dateMaps.get(f.other!)?.get(a[j].date);
          if (
            other &&
            other.availableDate <= p.availableDate &&
            other.date <= p.date
          )
            pairs.push({ a: a[j], b: other });
        }
        if (!pairs.length) return null;
        const latest = pairs[0],
          age =
            (Date.parse(p.availableDate) - Date.parse(latest.a.date)) /
            86400000;
        if (
          age >
          Math.min(
            definitions.get(f.series)!.maxAge,
            definitions.get(f.other!)!.maxAge,
          )
        )
          return null;
        record(f.series, latest.a);
        record(f.other!, latest.b);
        if (f.kind === "spread") return latest.a.value - latest.b.value;
        if (!latest.b.value) return null;
        if (f.kind === "ratio") return latest.a.value / latest.b.value;
        if (pairs.length !== n + 1) return null;
        const prior = pairs[n];
        if (!prior.a.value || !prior.b.value) return null;
        return (
          latest.a.value / latest.b.value / (prior.a.value / prior.b.value) - 1
        );
      }
      if (f.kind === "level") return o.value;
      if (f.kind === "return" || f.kind === "change") {
        const prior = a[i - n];
        if (!prior) return null;
        return f.kind === "change"
          ? o.value - prior.value
          : prior.value
            ? o.value / prior.value - 1
            : null;
      }
      if (i < n - 1) return null;
      const mean =
        a.slice(i - n + 1, i + 1).reduce((s, o) => s + o.value, 0) / n;
      return f.kind === "sma" ? mean : mean ? o.value / mean - 1 : null;
    };
    for (const key of needed) {
      context = key;
      let value: number | null = null;
      if (key === "price") {
        value = p.value;
        record("sp500", p);
      } else if (specs.has(key)) value = custom(specs.get(key)!);
      else if (key.startsWith("source."))
        value = available(key.slice(7)).o?.value ?? null;
      else if (key.startsWith("daily.")) {
        const r = daily.get(p.availableDate);
        value = r?.features[key.slice(6)] ?? null;
        if (r) fromDates(r.inputDates);
        record("sp500", p);
      } else if (key.startsWith("cross.")) {
        const r = cx.get(p.availableDate);
        value = r?.features[key.slice(6)] ?? null;
        if (r) {
          const dates = { ...r.inputDates };
          const matched =
            key === "cross.gold_relative20"
              ? r.inputDates.gold_spx_total_return_matched
              : key === "cross.rsp_relative5"
                ? r.inputDates.rsp_spx_total_return_matched
                : null;
          if (matched) {
            dates.spx_total_return = matched;
            dates[key === "cross.gold_relative20" ? "gold" : "rsp"] = matched;
          }
          fromDates(dates);
        }
        record("sp500", p);
      } else if (key.startsWith("monthly.")) {
        const r = monthlyAt(d.rows, p.availableDate);
        if (r) {
          value =
            key === "monthly.score"
              ? r.score
              : (r.features[key.slice(8)] ?? null);
          fromDates(
            Object.fromEntries(
              Object.entries(r.values).map(([id, v]) => [id, v.sourceDate]),
            ),
          );
        }
      }
      values[key] = value != null && Number.isFinite(value) ? value : null;
    }
    const buy = traceRule(recipe.buy, values, previous).result,
      sell = traceRule(recipe.sell, values, previous).result;
    let candidate: State | null = null,
      reason = "";
    if (buy == null || sell == null) {
      reason =
        "Required rule evidence is unavailable; retain the last confirmed regime. Confirmation restarts.";
      pending = 0;
      pendingState = null;
    } else {
      candidate =
        buy && sell
          ? (recipe.conflict ?? "Neutral")
          : buy
            ? "Buy"
            : sell
              ? "Sell"
              : recipe.otherwise === "hold"
                ? state
                : "Neutral";
      reason =
        buy && sell
          ? `Buy and Sell both match: conflict resolves to ${recipe.conflict ?? "Neutral"}${recipe.conflict && recipe.conflict !== "Neutral" ? " by explicit priority" : ""}.`
          : buy
            ? "Buy conditions match; Sell conditions do not."
            : sell
              ? "Sell conditions match; Buy conditions do not."
              : recipe.otherwise === "hold"
                ? "Neither rule matches: hold the last confirmed regime."
                : "Neither rule matches: Neutral fallback.";
      if (candidate === state && since) {
        pending = 0;
        pendingState = null;
      } else {
        pending = candidate === pendingState ? pending + 1 : 1;
        pendingState = candidate;
        if (pending >= recipe.confirmation) {
          state = candidate;
          since = p.availableDate;
          pending = 0;
          pendingState = null;
        } else
          reason += ` Awaiting ${pending}/${recipe.confirmation} consecutive sessions.`;
      }
    }
    const changed = since === p.availableDate;
    rows.push({
      date: p.availableDate,
      observationDate: p.date,
      price: p.value,
      state,
      candidate,
      since,
      pending,
      reason,
      values,
      sources,
      changed,
    });
    if (since) {
      const allocation = state === "Buy";
      if (priorAllocation == null || allocation !== priorAllocation) {
        events.push({
          rule: `custom:${recipe.id}`,
          label: recipe.name,
          date: p.availableDate,
          observationDate: p.date,
          direction: allocation ? "Buy" : "Sell",
          provisional: false,
          ...(priorAllocation == null ? { initial: true } : {}),
        });
        priorAllocation = allocation;
      }
    }
    previous = values;
  }
  return {
    rows,
    events,
    firstConfirmed: rows.find((r) => r.since)?.date ?? null,
  };
}
