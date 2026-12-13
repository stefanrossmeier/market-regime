export const REGIMES = [
  { id: 1, key: "STABLE_BULL", label: "Stable bull market", color: "#16a34a" },
  {
    id: 2,
    key: "VOLATILE_BULL",
    label: "Volatile bull market",
    color: "#2563eb",
  },
  {
    id: 3,
    key: "QUIET_SIDEWAYS",
    label: "Quiet sideways market",
    color: "#94a3b8",
  },
  { id: 4, key: "CHOPPY_MARKET", label: "Choppy market", color: "#f59e0b" },
  { id: 5, key: "SLOW_BEAR", label: "Slow bear market", color: "#9333ea" },
  {
    id: 6,
    key: "VOLATILE_BEAR",
    label: "Volatile bear market",
    color: "#e11d48",
  },
] as const;
export type Regime = (typeof REGIMES)[number]["key"];
export type TrendState = "BULLISH" | "NEUTRAL" | "BEARISH";
export type VolatilityState = "HIGH" | "NON_HIGH";
export type Status = "OK" | "INSUFFICIENT_HISTORY" | "STALE" | "INVALID_DATA";
export type Session = {
  date: string;
  sp500: number | null;
  vix: number | null;
  availableAt: string;
};
export type RegimeResult = {
  modelVersion: string;
  configHash: string;
  market: "SP500";
  frequency: "DAILY";
  asOfSession: string;
  availableAt: string;
  regimeId: number;
  regime: Regime;
  regimeLabel: string;
  trend: {
    rawScore: number;
    score: number;
    state: TrendState;
    instantaneousDirection: TrendState;
    strength: "STRONG" | "MODERATE" | "WEAK";
    momentum: Record<string, number>;
    logReturns: Record<string, number>;
    standardDeviations: Record<string, number>;
  };
  volatility: {
    rawScore: number;
    score: number;
    state: VolatilityState;
    instantaneousCategory: "LOW" | "NORMAL" | "HIGH" | "EXTREME";
    realizedVolatilityPct: number;
    impliedVolatilityPct: number;
    realizedVolatilityPercentile: number;
    vixPercentile: number;
  };
  regimeDurationSessions: number;
  regimeStartDate: string;
  previousRegime: Regime | null;
  previousSessionRegime: Regime | null;
  regimeChanged: boolean;
  dataQuality: { sp500Session: string; vixSession: string; warnings: string[] };
};
export type RegimeRow = Session & {
  status: Status;
  result: RegimeResult | null;
  warnings: string[];
};
export type Source = {
  id: "sp500" | "vix";
  symbol: string;
  file: string;
  url: string;
  retrievedAt: string;
  sha256: string;
  bytes: number;
};
export type Manifest = {
  schema: "regime-bronze-v2";
  runId: string;
  cutoff: string;
  sources: Source[];
  warnings: string[];
};
export type RegimeReport = {
  schema: "regime-v1";
  runId: string;
  calculatedAt: string;
  cutoff: string;
  eligibleSession: string;
  modelVersion: string;
  configHash: string;
  config: import("./regime-config").RegimeConfig;
  status: Status;
  latest: RegimeResult | null;
  rows: RegimeRow[];
  sources: Source[];
  warnings: string[];
};
export type UpdateStatus = {
  state: "running" | "success" | "error";
  stage: string;
  startedAt: string;
  finishedAt?: string;
  runId?: string;
  error?: string;
  pid?: number;
};
