import fs from "node:fs/promises";
import path from "node:path";
import { PROJECT_ROOT } from "./config";
export type BacktestCosts = {
  commissionBps: number;
  slippageBps: number;
  fixedFeePerOrder: number;
  initialCapital: number;
  currency: string;
};
export const DEFAULT_COSTS: BacktestCosts = {
  commissionBps: 5,
  slippageBps: 0,
  fixedFeePerOrder: 0,
  initialCapital: 10000,
  currency: "USD",
};
export async function readBacktestCosts(
  file = path.join(PROJECT_ROOT, "config/backtest.json"),
): Promise<BacktestCosts> {
  let input: Record<string, unknown>;
  try {
    input = JSON.parse(await fs.readFile(file, "utf8"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT")
      return { ...DEFAULT_COSTS };
    throw e;
  }
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new Error("Backtest settings must be a JSON object");
  for (const key of Object.keys(input))
    if (!Object.hasOwn(DEFAULT_COSTS, key))
      throw new Error(`Unknown backtest setting: ${key}`);
  const c = { ...DEFAULT_COSTS, ...input } as BacktestCosts;
  for (const key of [
    "commissionBps",
    "slippageBps",
    "fixedFeePerOrder",
    "initialCapital",
  ] as const)
    if (typeof c[key] !== "number" || !Number.isFinite(c[key]) || c[key] < 0)
      throw new Error(`Invalid backtest cost: ${key}`);
  if (
    c.initialCapital <= 0 ||
    typeof c.currency !== "string" ||
    !c.currency.trim()
  )
    throw new Error("Backtest capital/currency is invalid");
  if (orderCost(c, c.initialCapital) >= 1)
    throw new Error("Order costs must be less than order value");
  return c;
}
export function orderCost(c: BacktestCosts, capital: number) {
  return (
    (c.commissionBps + c.slippageBps) / 10000 + c.fixedFeePerOrder / capital
  );
}
export function eventRoundTrip(c: BacktestCosts) {
  return 2 * orderCost(c, c.initialCapital);
}
