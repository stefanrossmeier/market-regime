import { fileURLToPath } from "node:url";
import path from "node:path";
import { readFileSync } from "node:fs";
import type { SeriesDef } from "./types";
function locateRoot() {
  for (const start of [
    path.dirname(fileURLToPath(import.meta.url)),
    process.cwd(),
  ]) {
    let dir = start;
    for (let i = 0; i < 12; i++) {
      try {
        if (
          JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8"))
            .name === "market-regime-observatory"
        )
          return dir;
      } catch {}
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  throw new Error("Cannot locate project root");
}
export const PROJECT_ROOT = locateRoot();
export const dataRoot = () =>
  path.resolve(PROJECT_ROOT, process.env.REGIME_DATA_DIR || "data");
export const REGISTRY: SeriesDef[] = [
  {
    id: "sp500",
    label: "S&P 500",
    symbol: "^GSPC",
    provider: "yahoo",
    unit: "index",
    core: true,
    maxAge: 10,
    availability: "next-day",
  },
  {
    id: "gold",
    label: "Gold return index · spot then GLD",
    symbol: "GLD",
    provider: "yahoo",
    unit: "index",
    core: true,
    maxAge: 10,
    availability: "next-day",
  },
  {
    id: "vix",
    label: "VIX",
    symbol: "^VIX",
    provider: "yahoo",
    unit: "index",
    core: true,
    maxAge: 10,
    availability: "next-day",
  },
  {
    id: "yield_2y",
    label: "US Treasury · 2Y",
    symbol: "DGS2",
    provider: "fred",
    unit: "percent",
    core: true,
    maxAge: 14,
    availability: "two-business-days",
  },
  {
    id: "yield_10y",
    label: "US Treasury · 10Y",
    symbol: "DGS10",
    provider: "fred",
    unit: "percent",
    core: true,
    maxAge: 14,
    availability: "two-business-days",
  },
  {
    id: "fed_funds",
    label: "Fed Funds · daily DFF",
    symbol: "DFF",
    provider: "fred",
    unit: "percent",
    core: true,
    maxAge: 14,
    availability: "two-business-days",
  },
  {
    id: "hy_oas",
    label: "US high-yield OAS",
    symbol: "BAMLH0A0HYM2",
    provider: "fred",
    unit: "percent",
    core: true,
    maxAge: 14,
    availability: "two-business-days",
  },
  {
    id: "fed_funds_monthly",
    label: "Fed Funds · monthly average",
    symbol: "FEDFUNDS",
    provider: "fred",
    unit: "percent",
    core: false,
    maxAge: 75,
    availability: "monthly",
  },
  {
    id: "spx_total_return",
    label: "SPY adjusted · participation & benchmark",
    symbol: "SPY",
    provider: "yahoo",
    unit: "index",
    core: false,
    maxAge: 10,
    availability: "next-day",
    adjusted: true,
  },
];
// Optional extensions never shorten the original core history.
const extension = (
  id: string,
  label: string,
  symbol: string,
  provider: "yahoo" | "fred",
  adjusted = false,
): SeriesDef => ({
  id,
  label,
  symbol,
  provider,
  adjusted,
  unit: provider === "fred" && id !== "vix3m" ? "percent" : "index",
  core: false,
  maxAge: provider === "fred" ? 14 : 10,
  availability: provider === "fred" ? "two-business-days" : "next-day",
});
REGISTRY.push(
  extension("rsp", "Equal-weight S&P 500 · RSP", "RSP", "yahoo", true),
  extension("iwm", "Small caps · IWM", "IWM", "yahoo", true),
  extension("xly", "Consumer discretionary · XLY", "XLY", "yahoo", true),
  extension("xlp", "Consumer staples · XLP", "XLP", "yahoo", true),
  extension("xli", "Industrials · XLI", "XLI", "yahoo", true),
  extension("xlu", "Utilities · XLU", "XLU", "yahoo", true),
  extension(
    "vix3m",
    "Three-month implied volatility · Cboe / FRED",
    "VXVCLS",
    "fred",
  ),
  extension("yield_3m", "US Treasury · 3M", "DGS3MO", "fred"),
  extension(
    "ief",
    "Intermediate Treasuries · IEF adjusted",
    "IEF",
    "yahoo",
    true,
  ),
  extension("tlt", "Long Treasuries · TLT adjusted", "TLT", "yahoo", true),
  extension(
    "uup",
    "Dollar futures basket · UUP adjusted",
    "UUP",
    "yahoo",
    true,
  ),
  extension("real_10y", "US real Treasury yield · 10Y", "DFII10", "fred"),
);
export const RULES = {
  version: "rules-v1",
  buyThreshold: 35,
  sellThreshold: -35,
  confirmationMonths: 2,
  warningDelta: 20,
  weights: {
    trend: 2,
    momentum: 1,
    relative: 1,
    volatility: 1,
    credit: 1,
    rates: 1,
  },
} as const;
export const VINTAGE_NOTICE =
  "Historical states are latest-vintage reconstructions with modeled publication delays. Calculations use past data only; original historical release vintages are not verified. Recorded runs preserve what this system actually calculated.";
