import type { WarningEvent } from "./warning-signals";
export const CHART_SIGNALS = [
  {
    id: "macd-up",
    label: "Bullish MACD crossover",
    shortLabel: "MACD crossover",
    color: "#a35a00",
    dash: "6 4",
  },
  {
    id: "sma50-up",
    label: "Price reclaims SMA50",
    shortLabel: "SMA50 reclaim",
    color: "#0369a1",
    dash: "2 4",
  },
] as const;
export type ChartSignals = {
  schema: "chart-signals-v1";
  sourceRunId: string;
  sourceRowsHash: string;
  detectorVersion: string;
  events: WarningEvent[];
};
