/** Serializable rule language. No executable expressions or retrospective inputs. */
import type { State } from "./types";
export type FeatureInfo = {
  id: string;
  label: string;
  group: string;
  unit: string;
};
export type FeatureSpec = {
  id: string;
  label: string;
  series: string;
  other?: string;
  kind:
    | "level"
    | "sma"
    | "return"
    | "change"
    | "distance"
    | "ratio"
    | "spread"
    | "relativeReturn";
  window: number;
};
export type Operand =
  | { feature: string; offsetPercent?: number }
  | { value: number; unit?: "percent" };
export type Condition = {
  kind: "condition";
  left: string;
  operator: ">" | ">=" | "<" | "<=" | "crossAbove" | "crossBelow";
  right: Operand;
};
export type RuleGroup = {
  kind: "group";
  mode: "all" | "any";
  children: RuleNode[];
};
export type RuleNode = Condition | RuleGroup;
export type Recipe = {
  version: 1 | 2;
  id: string;
  name: string;
  features: FeatureSpec[];
  buy: RuleGroup;
  sell: RuleGroup;
  confirmation: number;
  otherwise: "Neutral" | "hold";
  conflict?: State;
};
export type RuleTrace = {
  label: string;
  feature?: string;
  rightFeature?: string;
  result: boolean | null;
  left?: number | null;
  right?: number | null;
  children?: RuleTrace[];
};
export type EditorRow = {
  date: string;
  observationDate: string;
  price: number;
  state: State;
  candidate: State | null;
  since: string | null;
  pending: number;
  reason: string;
  values: Record<string, number | null>;
  sources: Record<string, { observed: string; available: string }>;
  changed: boolean;
};
export const freshCondition = (): Condition => ({
  kind: "condition",
  left: "daily.sma50",
  operator: ">",
  right: { feature: "daily.sma200" },
});
export const defaultRecipe = (): Recipe => ({
  version: 2,
  id: "my-regime",
  name: "My 50 / 200 regime",
  features: [],
  buy: { kind: "group", mode: "all", children: [freshCondition()] },
  sell: {
    kind: "group",
    mode: "all",
    children: [{ ...freshCondition(), operator: "<" }],
  },
  confirmation: 1,
  otherwise: "Neutral",
});
export function references(node: RuleNode): string[] {
  return node.kind === "group"
    ? node.children.flatMap(references)
    : [node.left, ...("feature" in node.right ? [node.right.feature] : [])];
}
export function traceRule(
  node: RuleNode,
  values: Record<string, number | null>,
  previous: Record<string, number | null> = {},
): RuleTrace {
  if (node.kind === "group") {
    const children = node.children.map((n) => traceRule(n, values, previous));
    const results = children.map((c) => c.result);
    const result = !results.length
      ? null
      : node.mode === "all"
        ? results.includes(false)
          ? false
          : results.includes(null)
            ? null
            : true
        : results.includes(true)
          ? true
          : results.includes(null)
            ? null
            : false;
    return {
      label:
        node.mode === "all" ? "All conditions (AND)" : "Any condition (OR)",
      result,
      children,
    };
  }
  const resolve = (v: Record<string, number | null>) => {
    const base =
      "feature" in node.right
        ? (v[node.right.feature] ?? null)
        : node.right.value;
    if (base == null) return null;
    const out =
      "feature" in node.right
        ? base * (1 + (node.right.offsetPercent ?? 0) / 100)
        : node.right.unit === "percent"
          ? base / 100
          : base;
    return Number.isFinite(out) ? out : null;
  };
  const left = values[node.left] ?? null,
    right = resolve(values);
  const priorLeft = previous[node.left] ?? null,
    priorRight = resolve(previous);
  const rightLabel =
    "feature" in node.right
      ? `${node.right.feature}${node.right.offsetPercent != null ? ` (${node.right.offsetPercent >= 0 ? "+" : ""}${node.right.offsetPercent}%)` : ""}`
      : `${node.right.value}${node.right.unit === "percent" ? "%" : ""}`;
  let result: boolean | null = null;
  if (left != null && right != null)
    switch (node.operator) {
      case ">":
        result = left > right;
        break;
      case ">=":
        result = left >= right;
        break;
      case "<":
        result = left < right;
        break;
      case "<=":
        result = left <= right;
        break;
      case "crossAbove":
        result =
          priorLeft == null || priorRight == null
            ? null
            : priorLeft <= priorRight && left > right;
        break;
      case "crossBelow":
        result =
          priorLeft == null || priorRight == null
            ? null
            : priorLeft >= priorRight && left < right;
        break;
    }
  return {
    label: `${node.left} ${node.operator} ${rightLabel}`,
    result,
    feature: node.left,
    rightFeature: "feature" in node.right ? node.right.feature : undefined,
    left,
    right,
  };
}
export function validateRecipe(
  input: unknown,
  catalog: FeatureInfo[],
  seriesIds: string[],
): Recipe {
  const r = input as Recipe;
  if (
    !r ||
    (r.version !== 1 && r.version !== 2) ||
    typeof r.id !== "string" ||
    !/^[a-z][a-z0-9-]{1,47}$/.test(r.id) ||
    typeof r.name !== "string" ||
    !r.name.trim() ||
    r.name.length > 80
  )
    throw new Error(
      "Use a name and an ID of 2–48 lowercase letters, digits or hyphens",
    );
  if (
    !Number.isInteger(r.confirmation) ||
    r.confirmation < 1 ||
    r.confirmation > 20 ||
    !["Neutral", "hold"].includes(r.otherwise) ||
    (r.conflict != null && !["Neutral", "Buy", "Sell"].includes(r.conflict))
  )
    throw new Error(
      "Confirmation must be 1–20 sessions; choose a valid fallback",
    );
  if (!Array.isArray(r.features) || r.features.length > 20)
    throw new Error("Use at most 20 additional features");
  const keys = new Set(catalog.map((c) => c.id));
  for (const f of r.features) {
    if (
      !f ||
      !/^user\.[a-z][a-z0-9_]{1,40}$/.test(f.id) ||
      keys.has(f.id) ||
      typeof f.label !== "string" ||
      !f.label.trim() ||
      f.label.length > 80 ||
      !seriesIds.includes(f.series) ||
      ![
        "level",
        "sma",
        "return",
        "change",
        "distance",
        "ratio",
        "spread",
        "relativeReturn",
      ].includes(f.kind) ||
      !Number.isInteger(f.window) ||
      f.window < 1 ||
      f.window > 504
    )
      throw new Error(
        "Invalid feature: use a unique ID, existing symbol, operation and window of 1–504 observations",
      );
    if (
      ["ratio", "spread", "relativeReturn"].includes(f.kind) &&
      !seriesIds.includes(f.other || "")
    )
      throw new Error("Select a second symbol for the paired feature");
    keys.add(f.id);
  }
  let count = 0;
  const visit = (n: RuleNode, depth: number) => {
    if (!n || ++count > 60 || depth > 4)
      throw new Error("Use at most 60 rule nodes and four nested group levels");
    if (n.kind === "group") {
      if (
        !["all", "any"].includes(n.mode) ||
        !Array.isArray(n.children) ||
        !n.children.length ||
        n.children.length > 20
      )
        throw new Error("Every AND/OR group needs 1–20 conditions");
      n.children.forEach((c) => visit(c, depth + 1));
    } else if (
      n.kind !== "condition" ||
      !keys.has(n.left) ||
      ![">", ">=", "<", "<=", "crossAbove", "crossBelow"].includes(
        n.operator,
      ) ||
      !n.right ||
      ("feature" in n.right
        ? !keys.has(n.right.feature) ||
          (n.right.offsetPercent != null &&
            (!Number.isFinite(n.right.offsetPercent) ||
              n.right.offsetPercent < -100 ||
              n.right.offsetPercent > 10000))
        : !Number.isFinite(n.right.value) ||
          Math.abs(n.right.value) > 1e12 ||
          (n.right.unit != null && n.right.unit !== "percent"))
    )
      throw new Error("Select valid features, comparison and finite threshold");
  };
  if (r.buy?.kind !== "group" || r.sell?.kind !== "group")
    throw new Error("Buy and Sell must have condition groups");
  visit(r.buy, 0);
  visit(r.sell, 0);
  return { ...structuredClone(r), version: 2 };
}
