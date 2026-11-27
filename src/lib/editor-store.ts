import fs from "node:fs/promises";
import path from "node:path";
import { dataRoot } from "./config";
import {
  atomicJson,
  jsonFile,
  readDashboard,
  sha256,
  acquireLock,
} from "./storage";
import { editorCatalog, evaluateRecipe } from "./editor-engine";
import { validateRecipe, type Recipe } from "./rule-editor";
import { readBacktestCosts } from "./backtest-config";
import { simulatePortfolio } from "./backtesting";
import type { Observation } from "./types";
import type { CombinationRow } from "./combinations";
export async function editorInputs(root = dataRoot()) {
  const dashboard = await readDashboard(root),
    run = dashboard.runId;
  if (!/^[a-zA-Z0-9_-]+$/.test(run)) throw new Error("Invalid snapshot");
  const [series, cross] = await Promise.all([
    jsonFile<Record<string, Observation[]>>(
      path.join(root, "silver", run, "observations.json"),
    ),
    jsonFile<CombinationRow[]>(
      path.join(root, "gold", run, "cross-asset-features.json"),
    ).catch(() => []),
  ]);
  return { dashboard, series, cross, catalog: editorCatalog(dashboard, cross) };
}
export type SavedRecipe = {
  recipe: Recipe;
  savedAt: string;
  sourceRunId: string;
  recipeHash: string;
};
export async function savedRecipes(root = dataRoot()): Promise<SavedRecipe[]> {
  const dir = path.join(root, "editor", "recipes"),
    files = await fs.readdir(dir).catch((e: NodeJS.ErrnoException) => {
      if (e.code === "ENOENT") return [];
      throw e;
    });
  return Promise.all(
    files
      .filter((f) => /^[a-z][a-z0-9-]{1,47}\.json$/.test(f))
      .map((f) => jsonFile<SavedRecipe>(path.join(dir, f))),
  );
}
export async function previewRecipe(
  input: unknown,
  save = false,
  root = dataRoot(),
) {
  const { dashboard: d, series, cross, catalog } = await editorInputs(root),
    recipe = validateRecipe(
      input,
      catalog,
      d.registry.map((s) => s.id),
    );
  const result = evaluateRecipe(recipe, d, series, cross),
    costs = await readBacktestCosts(),
    hash = sha256(JSON.stringify(recipe));
  const simulate = (rule: string, label: string) =>
    result.firstConfirmed
      ? simulatePortfolio(
          rule,
          label,
          result.events,
          series,
          d.asOf,
          result.firstConfirmed,
          "9999-12-31",
          "later",
          costs,
        )
      : null;
  const summary = (p: ReturnType<typeof simulate>) =>
    p ? (({ curve, trades, ...rest }) => rest)(p) : null;
  const report = {
    saved: save,
    ...result,
    recipe,
    recipeHash: hash,
    sourceRunId: d.runId,
    asOf: d.asOf,
    generatedAt: new Date().toISOString(),
    costs,
    portfolios: [
      summary(simulate(`custom:${recipe.id}`, recipe.name)),
      summary(simulate("buy-hold", "Buy and hold SPY")),
    ].filter(Boolean),
  };
  if (save) {
    const unlock = await acquireLock(root);
    try {
      const record: SavedRecipe = {
        recipe,
        savedAt: report.generatedAt,
        sourceRunId: d.runId,
        recipeHash: hash,
      };
      await atomicJson(
        path.join(root, "editor", "recipes", `${recipe.id}.json`),
        record,
      );
      await atomicJson(
        path.join(
          root,
          "gold",
          "experiments",
          `${Date.now()}-${crypto.randomUUID()}.json`,
        ),
        report,
      );
    } finally {
      await unlock();
    }
  }
  return report;
}
export type EditorReport = Awaited<ReturnType<typeof previewRecipe>>;
