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
  availability: "next-day" | "two-business-days" | "monthly" | "same-day";
};
export type Observation = {
  seriesId: string;
  date: string;
  value: number;
  availableDate: string;
  source: string;
  firstSeenAt: string;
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
