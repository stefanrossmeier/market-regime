export const MONTHLY_ZONE_COLOR = "#4338ca";
export const MONTHLY_ZONE_CONFIG = {
  version: "monthly-zones-v3",
  pivotMonths: 2,
  minimumProminence: 0.05,
  halfWidth: 0.01,
  minimumContacts: 3,
  maximumRepeatedZones: 4,
  majorSwingProminence: 0.1,
  majorSwingMeasure: "larger-side-excursion",
  minimumDominanceMonths: 6,
  minimumHistoricalDominanceMonths: 24,
  maximumHistoricalZones: 6,
  historicalHalfWidth: 0.015,
  maximumMajorSwings: 2,
  maximumContactAgeMonths: 24,
  dailyPivotSessions: 3,
  minimumContactSeparation: 10,
  departureSessions: 5,
  evidenceLeadSessions: 5,
  minimumSeparation: 0.025,
  minimumPriceRatio: 0.5,
  maximumPriceRatio: 1.5,
} as const;
export type OhlcBar = {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  availableAt: string;
};
export type MonthlyBar = {
  period: string;
  session: string;
  availableAt: string;
  open: number;
  high: number;
  low: number;
  close: number;
  valid: boolean;
  highSession?: string;
  lowSession?: string;
  highClose?: number;
  lowClose?: number;
};
export type ZoneContact = {
  period: string;
  session: string;
  side: "ABOVE" | "BELOW";
  price: number;
  close: number;
  extremum: "HIGH" | "LOW";
  confirmedSession: string;
};
export type MonthlyDominance = {
  leftMonths: number;
  rightMonths: number;
  radiusMonths: number;
  spanMonths: number;
  spanStart: string;
  spanEnd: string;
  leftBoundary: "MORE_EXTREME" | "DATA_GAP" | "HISTORY_START" | "AS_OF";
  rightBoundary: "MORE_EXTREME" | "DATA_GAP" | "HISTORY_START" | "AS_OF";
  nearestMoreExtremeBefore: string | null;
  nearestMoreExtremeAfter: string | null;
  asOfSession: string;
};
export type MonthlyZone = {
  id: string;
  timeframe: "MONTHLY";
  kind: "REPEATED" | "MAJOR_SWING" | "HISTORY_HIGH";
  center: number;
  historical?: boolean;
  lower: number;
  upper: number;
  anchorPeriod: string;
  anchorSession: string;
  anchorPrice: number;
  knownFrom: string;
  knownAt: string;
  contacts: ZoneContact[];
  notableExtrema?: ZoneContact[];
  fromAbove: number;
  fromBelow: number;
  twoSided: boolean;
  prominence: number;
  reversalProminence: number;
  dominance: MonthlyDominance;
  qualificationReasons: string[];
  score: number;
};
export type ZoneSnapshot = {
  session: string;
  period: string;
  availableAt: string;
  zones: MonthlyZone[];
};
export type MonthlyZonesReport = {
  schema: "monthly-zones-v1";
  sourceRunId: string;
  sourceRowsHash: string;
  sourceOhlcHash: string;
  config: typeof MONTHLY_ZONE_CONFIG;
  historyStart: string | null;
  asOfSession: string;
  status: "OK" | "UNAVAILABLE";
  warnings: string[];
  snapshots: ZoneSnapshot[];
};
export type ZoneSpan = {
  zone: MonthlyZone;
  x1: number;
  x2: number;
  label: boolean;
  knownX: number;
};
