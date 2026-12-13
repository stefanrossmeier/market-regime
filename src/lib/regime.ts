import { createHash } from "node:crypto";
import {
  DEFAULT_CONFIG,
  requiredPrices,
  validateConfig,
  type RegimeConfig,
} from "./regime-config";
import {
  REGIMES,
  type TrendState,
  type VolatilityState,
  type Session,
  type RegimeResult,
  type RegimeRow,
} from "./regime-types";
import { isSession, sessionsBetween } from "./calendar";
import { addDays } from "./dates";
export const configIdentity = (c: RegimeConfig) =>
  createHash("sha256")
    .update(JSON.stringify(validateConfig(c)))
    .digest("hex");
export function sampleStd(xs: number[]) {
  if (xs.length < 2 || !xs.every(Number.isFinite))
    throw new Error("Standard deviation needs at least two finite values");
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(
    xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (xs.length - 1),
  );
}
export function percentile(x: number, history: number[]) {
  if (!Number.isFinite(x) || !history.length || !history.every(Number.isFinite))
    throw new Error("Percentile requires finite complete history");
  return (
    (100 * history.reduce((s, v) => s + (v < x ? 1 : v === x ? 0.5 : 0), 0)) /
    history.length
  );
}
export const ema = (raw: number, previous: number | undefined, span: number) =>
  previous === undefined
    ? raw
    : (2 / (span + 1)) * raw + (1 - 2 / (span + 1)) * previous;
export function trendDescription(t: number, c: RegimeConfig = DEFAULT_CONFIG) {
  const direction: TrendState =
    t >= c.trend.initialThreshold
      ? "BULLISH"
      : t <= -c.trend.initialThreshold
        ? "BEARISH"
        : "NEUTRAL";
  return {
    instantaneousDirection: direction,
    strength: (Math.abs(t) >= c.trend.strongThreshold
      ? "STRONG"
      : direction === "NEUTRAL"
        ? "WEAK"
        : "MODERATE") as "STRONG" | "WEAK" | "MODERATE",
  };
}
export function volatilityCategory(
  v: number,
  c: RegimeConfig = DEFAULT_CONFIG,
) {
  return v < c.volatility.lowBoundary
    ? "LOW"
    : v < c.volatility.highBoundary
      ? "NORMAL"
      : v < c.volatility.extremeBoundary
        ? "HIGH"
        : "EXTREME";
}
export function axisStates(
  t: number,
  v: number,
  previous: RegimeResult | null,
  c: RegimeConfig = DEFAULT_CONFIG,
): { trend: TrendState; volatility: VolatilityState } {
  if (!previous || !c.hysteresis)
    return {
      trend: trendDescription(t, c).instantaneousDirection,
      volatility: v >= c.volatility.highBoundary ? "HIGH" : "NON_HIGH",
    };
  const p = previous.trend.state,
    e = c.trend.entryThreshold,
    x = c.trend.exitThreshold;
  const trend: TrendState =
    p === "BULLISH"
      ? t <= -e
        ? "BEARISH"
        : t <= x
          ? "NEUTRAL"
          : "BULLISH"
      : p === "BEARISH"
        ? t >= e
          ? "BULLISH"
          : t >= -x
            ? "NEUTRAL"
            : "BEARISH"
        : t >= e
          ? "BULLISH"
          : t <= -e
            ? "BEARISH"
            : "NEUTRAL";
  const volatility: VolatilityState =
    previous.volatility.state === "HIGH"
      ? v <= c.volatility.exitThreshold
        ? "NON_HIGH"
        : "HIGH"
      : v >= c.volatility.entryThreshold
        ? "HIGH"
        : "NON_HIGH";
  return { trend, volatility };
}
export function mapRegime(trend: TrendState, volatility: VolatilityState) {
  return REGIMES[
    (trend === "BULLISH" ? 0 : trend === "NEUTRAL" ? 2 : 4) +
      (volatility === "HIGH" ? 1 : 0)
  ];
}
export function rawFeatures(
  history: Session[],
  c: RegimeConfig = DEFAULT_CONFIG,
) {
  if (history.length < requiredPrices(c))
    throw new Error("Insufficient history");
  const prices = history.map((x) => x.sp500!),
    returns = prices.slice(1).map((p, i) => Math.log(p / prices[i]));
  const momentum: Record<string, number> = {},
    logReturns: Record<string, number> = {},
    standardDeviations: Record<string, number> = {},
    warnings: string[] = [];
  for (const n of c.trend.lookbacks) {
    const l = Math.log(prices.at(-1)! / prices[prices.length - 1 - n]),
      s = sampleStd(returns.slice(-n));
    momentum[n] =
      s <= c.trend.epsilon && Math.abs(l) <= c.trend.epsilon
        ? 0
        : l / (Math.max(s, c.trend.epsilon) * Math.sqrt(n));
    logReturns[n] = l;
    standardDeviations[n] = s;
    if (s <= c.trend.epsilon)
      warnings.push(`Near-zero return variance over ${n} sessions`);
  }
  const weighted = c.trend.lookbacks.reduce(
      (sum, n, i) => sum + c.trend.weights[i] * momentum[n],
      0,
    ),
    trendRaw = 100 * Math.tanh(weighted);
  const n = c.volatility.realizedLookback,
    w = c.volatility.percentileLookback;
  const rv: number[] = [];
  for (let end = returns.length - w; end <= returns.length; end++)
    rv.push(
      100 *
        Math.sqrt(c.annualizationSessions) *
        sampleStd(returns.slice(end - n, end)),
    );
  const realizedVolatilityPct = rv.at(-1)!,
    impliedVolatilityPct = history.at(-1)!.vix!;
  const realizedVolatilityPercentile = percentile(
      realizedVolatilityPct,
      rv.slice(0, -1),
    ),
    vixPercentile = percentile(
      impliedVolatilityPct,
      history.slice(-w - 1, -1).map((x) => x.vix!),
    );
  return {
    trendRaw,
    volatilityRaw:
      c.volatility.realizedWeight * realizedVolatilityPercentile +
      c.volatility.impliedWeight * vixPercentile,
    momentum,
    logReturns,
    standardDeviations,
    realizedVolatilityPct,
    impliedVolatilityPct,
    realizedVolatilityPercentile,
    vixPercentile,
    warnings,
  };
}
export type EngineState = {
  configHash: string;
  history: Session[];
  previous: RegimeResult | null;
  lastRow: RegimeRow | null;
  discontinuous: boolean;
};
export class RegimeEngine {
  readonly config: RegimeConfig;
  readonly hash: string;
  private state: EngineState;
  constructor(config: RegimeConfig = DEFAULT_CONFIG, checkpoint?: EngineState) {
    this.config = structuredClone(validateConfig(config));
    this.hash = configIdentity(this.config);
    if (checkpoint && checkpoint.configHash !== this.hash)
      throw new Error("Checkpoint configuration changed; replay history");
    this.state = checkpoint
      ? structuredClone(checkpoint)
      : {
          configHash: this.hash,
          history: [],
          previous: null,
          lastRow: null,
          discontinuous: false,
        };
  }
  snapshot() {
    return structuredClone(this.state);
  }
  push(session: Session): RegimeRow {
    if (
      !isSession(session.date) ||
      !Number.isFinite(Date.parse(session.availableAt))
    )
      throw new Error("Invalid session date or availability timestamp");
    const last = this.state.lastRow;
    if (last && session.date <= last.date) {
      if (
        session.date === last.date &&
        session.sp500 === last.sp500 &&
        session.vix === last.vix &&
        session.availableAt === last.availableAt
      )
        return structuredClone(last);
      throw new Error(
        "Historical correction or out-of-order input; replay history",
      );
    }
    let warnings: string[] = [];
    if (
      last &&
      sessionsBetween(addDays(last.date, 1), session.date).length > 1
    ) {
      this.state.history = [];
      this.state.previous = null;
      this.state.discontinuous = true;
      warnings.push("Missing expected session; state continuity reset");
    }
    const valid = [session.sp500, session.vix].every(
      (x) => typeof x === "number" && Number.isFinite(x) && x > 0,
    );
    let result: RegimeResult | null = null,
      status: RegimeRow["status"] = "INSUFFICIENT_HISTORY";
    if (!valid) {
      status = "INVALID_DATA";
      warnings.push(
        "Missing or invalid final S&P 500 / VIX close; no return or regime imputed",
      );
      this.state.history = [];
      this.state.previous = null;
      this.state.discontinuous = true;
    } else {
      this.state.history.push({ ...session });
      if (this.state.history.length > requiredPrices(this.config))
        this.state.history.shift();
      if (this.state.history.length >= requiredPrices(this.config)) {
        const f = rawFeatures(this.state.history, this.config),
          p = this.state.previous;
        const t = ema(f.trendRaw, p?.trend.score, this.config.emaSpan),
          v = ema(f.volatilityRaw, p?.volatility.score, this.config.emaSpan);
        const axes = axisStates(t, v, p, this.config),
          regime = mapRegime(axes.trend, axes.volatility),
          changed = !!p && p.regime !== regime.key;
        warnings.push(...f.warnings);
        if (this.state.discontinuous && !p)
          warnings.push(
            "State discontinuity: initialized after full valid windows restored",
          );
        result = {
          modelVersion: this.config.modelVersion,
          configHash: this.hash,
          market: "SP500",
          frequency: "DAILY",
          asOfSession: session.date,
          availableAt: session.availableAt,
          regimeId: regime.id,
          regime: regime.key,
          regimeLabel: regime.label,
          trend: {
            rawScore: f.trendRaw,
            score: t,
            state: axes.trend,
            ...trendDescription(t, this.config),
            momentum: f.momentum,
            logReturns: f.logReturns,
            standardDeviations: f.standardDeviations,
          },
          volatility: {
            rawScore: f.volatilityRaw,
            score: v,
            state: axes.volatility,
            instantaneousCategory: volatilityCategory(v, this.config),
            realizedVolatilityPct: f.realizedVolatilityPct,
            impliedVolatilityPct: f.impliedVolatilityPct,
            realizedVolatilityPercentile: f.realizedVolatilityPercentile,
            vixPercentile: f.vixPercentile,
          },
          regimeDurationSessions:
            !p || changed ? 1 : p.regimeDurationSessions + 1,
          regimeStartDate: !p || changed ? session.date : p.regimeStartDate,
          previousRegime: changed ? p!.regime : p?.previousRegime || null,
          previousSessionRegime: p?.regime || null,
          regimeChanged: changed,
          dataQuality: {
            sp500Session: session.date,
            vixSession: session.date,
            warnings: [...warnings],
          },
        };
        this.state.previous = result;
        this.state.discontinuous = false;
        status = "OK";
      }
    }
    const row = { ...session, status, result, warnings };
    this.state.lastRow = row;
    return structuredClone(row);
  }
}
export function replayHistory(
  sessions: Session[],
  c: RegimeConfig = DEFAULT_CONFIG,
) {
  const engine = new RegimeEngine(c);
  const rows = sessions.map((s) => engine.push(s));
  return { rows, state: engine.snapshot() };
}
