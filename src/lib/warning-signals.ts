import type { RegimeRow, TrendState } from "./regime-types";
import { isSession, sessionsBetween } from "./calendar";
import { addDays } from "./dates";
export type WarningDirection = "UP" | "DOWN";
export const WARNING_RULES = [
  { id: "rsi-up", label: "RSI oversold recovery", direction: "UP" },
  { id: "rsi-down", label: "RSI overbought retreat", direction: "DOWN" },
  { id: "macd-up", label: "MACD bullish signal cross", direction: "UP" },
  { id: "macd-down", label: "MACD bearish signal cross", direction: "DOWN" },
  { id: "sma50-up", label: "Price reclaims SMA50", direction: "UP" },
  { id: "sma50-down", label: "Price loses SMA50", direction: "DOWN" },
  { id: "golden-cross", label: "Golden cross 50/200", direction: "UP" },
  { id: "death-cross", label: "Death cross 50/200", direction: "DOWN" },
  { id: "channel-up", label: "20-session closing breakout", direction: "UP" },
  {
    id: "channel-down",
    label: "20-session closing breakdown",
    direction: "DOWN",
  },
  {
    id: "bollinger-up",
    label: "Lower Bollinger band reentry",
    direction: "UP",
  },
  {
    id: "bollinger-down",
    label: "Upper Bollinger band reentry",
    direction: "DOWN",
  },
  { id: "double-bottom", label: "Confirmed double bottom", direction: "UP" },
  { id: "double-top", label: "Confirmed double top", direction: "DOWN" },
  {
    id: "inverse-head-shoulders",
    label: "Confirmed inverse head and shoulders",
    direction: "UP",
  },
  {
    id: "head-shoulders",
    label: "Confirmed head and shoulders",
    direction: "DOWN",
  },
  { id: "quiet-after-bull", label: "Bull → quiet sideways", direction: "DOWN" },
  { id: "quiet-after-bear", label: "Bear → quiet sideways", direction: "UP" },
  { id: "choppy-after-bull", label: "Bull → choppy market", direction: "DOWN" },
  { id: "choppy-after-bear", label: "Bear → choppy market", direction: "UP" },
  {
    id: "bull-volatility-rise",
    label: "Stable bull → volatile bull",
    direction: "DOWN",
  },
] as const;
export type WarningId = (typeof WARNING_RULES)[number]["id"];
export type WarningEvent = {
  id: WarningId;
  date: string;
  availableAt: string;
  index: number;
  direction: WarningDirection;
  regime: string;
  trend: TrendState;
  inputs: Record<string, number | string>;
  patternStartDate?: string;
  pivotConfirmedAt?: string;
};
export const WARNING_PROTOCOL = {
  version: "warnings-research-v1",
  primaryHorizon: 21,
  cooldownSessions: 22,
  turnHorizon: 21,
  turnPersistence: 5,
  pivotRadius: 3,
  geometryTolerance: 0.03,
  geometryProminence: 0.03,
  geometryMinSpan: 10,
  geometryMaxSpan: 126,
  validationStart: "2010-01-01",
  testStart: "2018-01-01",
  minimumAlerts: 20,
  minimumHitRate: 0.6,
  minimumLift: 0.08,
  minimumTurnPrecision: 0.5,
  bootstrapDraws: 2000,
  bootstrapSeed: 41783,
} as const;
export function rsiSeries(prices: number[], span = 14): (number | null)[] {
  const out: (number | null)[] = prices.map(() => null);
  let gain = 0,
    loss = 0;
  for (let i = 1; i < prices.length; i++) {
    const change = prices[i] - prices[i - 1],
      g = Math.max(change, 0),
      l = Math.max(-change, 0);
    if (i <= span) {
      gain += g / span;
      loss += l / span;
    } else {
      gain = (gain * (span - 1) + g) / span;
      loss = (loss * (span - 1) + l) / span;
    }
    if (i >= span)
      out[i] =
        gain === 0 && loss === 0
          ? 50
          : loss === 0
            ? 100
            : 100 - 100 / (1 + gain / loss);
  }
  return out;
}
const average = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
export function emaSeries(prices: number[], span: number) {
  const out: number[] = [];
  for (const p of prices)
    out.push(
      out.length
        ? (2 / (span + 1)) * p + (1 - 2 / (span + 1)) * out.at(-1)!
        : p,
    );
  return out;
}
type Pivot = {
  index: number;
  price: number;
  kind: "H" | "L";
  confirmedIndex: number;
};
function populationStd(xs: number[]) {
  const m = average(xs);
  return Math.sqrt(average(xs.map((x) => (x - m) ** 2)));
}
export function detectWarnings(rows: RegimeRow[]): WarningEvent[] {
  const events: WarningEvent[] = [],
    lastAlert = new Map<WarningId, number>();
  let segment: RegimeRow[] = [];
  const process = () => {
    if (segment.length < 201) return;
    const prices = segment.map((r) => r.sp500!),
      rsi = rsiSeries(prices),
      fast = emaSeries(prices, 12),
      slow = emaSeries(prices, 26),
      macd = fast.map((p, i) => p - slow[i]),
      signal = emaSeries(macd, 9);
    const features = prices.map((p, i) => {
      const p20 = prices.slice(Math.max(0, i - 19), i + 1),
        mid = average(p20),
        sd = populationStd(p20);
      return {
        p,
        sma50: i >= 49 ? average(prices.slice(i - 49, i + 1)) : NaN,
        sma200: i >= 199 ? average(prices.slice(i - 199, i + 1)) : NaN,
        lower: mid - 2 * sd,
        upper: mid + 2 * sd,
        rsi: rsi[i],
        macd: macd[i],
        signal: signal[i],
        channelHigh: i >= 20 ? Math.max(...prices.slice(i - 20, i)) : NaN,
        channelLow: i >= 20 ? Math.min(...prices.slice(i - 20, i)) : NaN,
      };
    });
    const pivots: Pivot[] = [],
      usedPatterns = new Set<string>();
    for (let i = 0; i < segment.length; i++) {
      const row = segment[i],
        p = features[i],
        prev = features[i - 1],
        previousRow = segment[i - 1],
        globalIndex = rows.indexOf(row);
      const j = i - WARNING_PROTOCOL.pivotRadius;
      if (j >= 3) {
        const neighbors = [
            ...prices.slice(j - 3, j),
            ...prices.slice(j + 1, i + 1),
          ],
          kind = neighbors.every((v) => prices[j] > v)
            ? "H"
            : neighbors.every((v) => prices[j] < v)
              ? "L"
              : null;
        if (kind) {
          const pivot: Pivot = {
              index: j,
              price: prices[j],
              kind,
              confirmedIndex: i,
            },
            last = pivots.at(-1);
          if (last?.kind === kind) {
            if (
              kind === "H" ? pivot.price > last.price : pivot.price < last.price
            )
              pivots[pivots.length - 1] = pivot;
          } else pivots.push(pivot);
        }
      }
      if (!row.result || !prev || i < 200) continue;
      const emit = (
        id: WarningId,
        inputs: WarningEvent["inputs"],
        pattern?: Pivot[],
      ) => {
        const rule = WARNING_RULES.find((r) => r.id === id)!;
        if (
          rule.direction === "UP"
            ? row.result!.trend.state === "BULLISH"
            : row.result!.trend.state === "BEARISH"
        )
          return;
        if (
          globalIndex - (lastAlert.get(id) ?? -Infinity) <
          WARNING_PROTOCOL.cooldownSessions
        )
          return;
        events.push({
          id,
          date: row.date,
          availableAt: row.availableAt,
          index: globalIndex,
          direction: rule.direction,
          regime: row.result!.regime,
          trend: row.result!.trend.state,
          inputs,
          ...(pattern
            ? {
                patternStartDate: segment[pattern[0].index].date,
                pivotConfirmedAt: segment[pattern.at(-1)!.confirmedIndex].date,
              }
            : {}),
        });
        lastAlert.set(id, globalIndex);
      };
      if (prev.rsi !== null && p.rsi !== null) {
        if (prev.rsi <= 30 && p.rsi > 30)
          emit("rsi-up", { rsi: p.rsi, previousRsi: prev.rsi });
        if (prev.rsi >= 70 && p.rsi < 70)
          emit("rsi-down", { rsi: p.rsi, previousRsi: prev.rsi });
      }
      if (prev.macd <= prev.signal && p.macd > p.signal)
        emit("macd-up", { macd: p.macd, signal: p.signal });
      if (prev.macd >= prev.signal && p.macd < p.signal)
        emit("macd-down", { macd: p.macd, signal: p.signal });
      if (prev.p <= prev.sma50 && p.p > p.sma50)
        emit("sma50-up", { close: p.p, sma50: p.sma50 });
      if (prev.p >= prev.sma50 && p.p < p.sma50)
        emit("sma50-down", { close: p.p, sma50: p.sma50 });
      if (prev.sma50 <= prev.sma200 && p.sma50 > p.sma200)
        emit("golden-cross", { sma50: p.sma50, sma200: p.sma200 });
      if (prev.sma50 >= prev.sma200 && p.sma50 < p.sma200)
        emit("death-cross", { sma50: p.sma50, sma200: p.sma200 });
      if (p.p > p.channelHigh && prev.p <= prev.channelHigh)
        emit("channel-up", { close: p.p, priorChannelHigh: p.channelHigh });
      if (p.p < p.channelLow && prev.p >= prev.channelLow)
        emit("channel-down", { close: p.p, priorChannelLow: p.channelLow });
      if (prev.p < prev.lower && p.p >= p.lower)
        emit("bollinger-up", { close: p.p, lowerBand: p.lower });
      if (prev.p > prev.upper && p.p <= p.upper)
        emit("bollinger-down", { close: p.p, upperBand: p.upper });
      const old = previousRow?.result;
      if (old && row.result.trend.state === "NEUTRAL") {
        if (old.trend.state === "BULLISH")
          emit(
            row.result.volatility.state === "HIGH"
              ? "choppy-after-bull"
              : "quiet-after-bull",
            { previousRegime: old.regime, currentRegime: row.result.regime },
          );
        if (old.trend.state === "BEARISH")
          emit(
            row.result.volatility.state === "HIGH"
              ? "choppy-after-bear"
              : "quiet-after-bear",
            { previousRegime: old.regime, currentRegime: row.result.regime },
          );
      }
      if (
        old?.regime === "STABLE_BULL" &&
        row.result.regime === "VOLATILE_BULL"
      )
        emit("bull-volatility-rise", {
          previousRegime: old.regime,
          currentRegime: row.result.regime,
          vix: row.vix!,
        });
      const emitPattern = (
        id: WarningId,
        pattern: Pivot[],
        neckline: number,
        breaks: boolean,
      ) => {
        const signature = id + ":" + pattern.map((p) => p.index).join(",");
        if (breaks && !usedPatterns.has(signature)) {
          usedPatterns.add(signature);
          emit(
            id,
            {
              close: p.p,
              neckline,
              confirmedPivotSession:
                segment[pattern.at(-1)!.confirmedIndex].date,
            },
            pattern,
          );
        }
      };
      const triple = pivots.slice(-3);
      if (triple.length === 3) {
        const [a, b, c] = triple,
          span = c.index - a.index;
        if (
          span >= 10 &&
          span <= 126 &&
          i - c.index <= 63 &&
          Math.abs(c.price / a.price - 1) <= 0.03
        ) {
          if (
            a.kind === "L" &&
            b.kind === "H" &&
            c.kind === "L" &&
            b.price / Math.max(a.price, c.price) - 1 >= 0.03
          )
            emitPattern("double-bottom", triple, b.price, p.p > b.price);
          if (
            a.kind === "H" &&
            b.kind === "L" &&
            c.kind === "H" &&
            Math.min(a.price, c.price) / b.price - 1 >= 0.03
          )
            emitPattern("double-top", triple, b.price, p.p < b.price);
        }
      }
      const five = pivots.slice(-5);
      if (five.length === 5) {
        const [a, b, c, d, e] = five,
          span = e.index - a.index,
          neck =
            b.price +
            ((d.price - b.price) * (i - b.index)) / (d.index - b.index);
        if (
          span >= 10 &&
          span <= 126 &&
          i - e.index <= 63 &&
          Math.abs(e.price / a.price - 1) <= 0.03
        ) {
          if (
            five.map((p) => p.kind).join("") === "HLHLH" &&
            c.price / Math.max(a.price, e.price) - 1 >= 0.03
          )
            emitPattern("head-shoulders", five, neck, p.p < neck);
          if (
            five.map((p) => p.kind).join("") === "LHLHL" &&
            Math.min(a.price, e.price) / c.price - 1 >= 0.03
          )
            emitPattern("inverse-head-shoulders", five, neck, p.p > neck);
        }
      }
    }
  };
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i],
      prior = segment.at(-1),
      valid =
        isSession(row.date) &&
        [row.sp500, row.vix].every(
          (x) => typeof x === "number" && Number.isFinite(x) && x > 0,
        );
    const gap =
      prior && sessionsBetween(addDays(prior.date, 1), row.date).length > 1;
    if (!valid || gap) {
      process();
      segment = [];
    }
    if (valid) segment.push(row);
  }
  process();
  return events.sort((a, b) => a.index - b.index || a.id.localeCompare(b.id));
}
