export type State = "Buy" | "Neutral" | "Sell";
export type Unit = "index" | "usd" | "percent" | "number";
export type SeriesDef = {
  id: string;
  label: string;
  symbol: string;
  provider: "yahoo" | "fred" | "import";
  unit: Unit;
  core: boolean;
  maxAge: number;
  adjusted?: boolean;
  availability: "next-day" | "two-business-days" | "monthly" | "same-day";
};
export type Observation = {
  seriesId: string;
  date: string;
  value: number;
  availableDate: string;
  source: string;
  firstSeenAt: string | null;
};
export type Point = {
  value: number | null;
  sourceDate: string | null;
  age: number | null;
  status: "fresh" | "stale" | "missing";
};
export type DailyRow = { date: string; values: Record<string, Point> };
export type MonthlyRow = DailyRow & {
  period: string;
  decisionDate: string;
  complete: boolean;
};
export type Component = {
  id: string;
  label: string;
  vote: number | null;
  weight: number;
  contribution: number | null;
  explanation: string;
};
export type FeatureRow = MonthlyRow & {
  features: Record<string, number | null>;
  components: Component[];
  score: number | null;
  candidateState: State | null;
  confirmedState: State;
  confirmedSince: string | null;
  pendingState: State | null;
  pendingCount: number;
  warning: string | null;
  changed: boolean;
  evidenceAvailable: boolean;
};
export type Transition = {
  date: string;
  period: string;
  from: State;
  to: State;
  score: number;
};
export type SourceFile = {
  series: SeriesDef;
  file: string;
  url: string;
  provider: string;
  retrievedAt: string;
  sha256: string;
  bytes: number;
};
export type BronzeManifest = {
  runId: string;
  asOf: string;
  retrievedAt: string;
  sources: SourceFile[];
  warnings: string[];
};
export type Coverage = {
  id: string;
  label: string;
  unit: Unit;
  provider: string;
  firstDate: string | null;
  lastDate: string | null;
  latest: Point;
  core: boolean;
};
export type SignalEvent = {
  date: string;
  period: string;
  kind:
    | "defensive"
    | "buy-lost"
    | "deterioration"
    | "buy-regained"
    | "defensive-easing"
    | "improvement";
  direction: "improving" | "deteriorating";
  label: string;
  score: number;
  priorScore: number;
  provisional: boolean;
};
export type ResearchSignal = {
  id: string;
  label: string;
  cadence: string;
  stance: "Buy" | "Sell" | null;
  value: number | null;
  threshold: number | null;
  date: string | null;
  description: string;
  source: string;
  adaptation: string;
};
export type ResearchEvent = {
  initial?: boolean;
  date: string;
  observationDate: string;
  rule: string;
  label: string;
  direction: "Buy" | "Sell";
  provisional: boolean;
};
export type EvaluationRow = {
  rule: string;
  label: string;
  direction: "Buy" | "Sell";
  horizon: number;
  sample: "earlier" | "later";
  n: number;
  wins: number;
  winRate: number | null;
  meanEdge: number | null;
  qualified: boolean;
  skippedOverlap: number;
};
export type Research = {
  signals: ResearchSignal[];
  events: ResearchEvent[];
  evaluation: EvaluationRow[];
  benchmark: string;
  primaryHorizon: number;
  split: string;
  roundTripCost: number;
  definition: string;
  baseRates: { horizon: number; n: number; buyWinRate: number | null }[];
};
export type Dashboard = {
  schema: "features-v1";
  ruleVersion: "rules-v1";
  runId: string;
  generatedAt: string;
  asOf: string;
  commonStart: string;
  firstScoreDate: string | null;
  vintageNotice: string;
  rows: FeatureRow[];
  transitions: Transition[];
  events: SignalEvent[];
  research: Research;
  timing?: import("./backtesting").TimingReport;
  turns?: import("./turn-evaluation").TurnResearch;
  coverage: Coverage[];
  registry: SeriesDef[];
  warnings: string[];
  configHash: string;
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
