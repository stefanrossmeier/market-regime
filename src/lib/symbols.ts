import path from "node:path";
import { dataRoot, REGISTRY } from "./config";
import { jsonFile, atomicJson, acquireLock } from "./storage";
import { listImports } from "./imports";
import type { SeriesDef } from "./types";
export async function listSymbols(root = dataRoot()): Promise<SeriesDef[]> {
  return jsonFile<SeriesDef[]>(path.join(root, "symbols.json")).catch(
    (e: NodeJS.ErrnoException) => {
      if (e.code === "ENOENT") return [];
      throw e;
    },
  );
}
export async function addSymbol(
  symbol: unknown,
  label: unknown,
  root = dataRoot(),
) {
  if (
    typeof symbol !== "string" ||
    !/^\^?[A-Za-z0-9][A-Za-z0-9.=^-]{0,23}$/.test(symbol)
  )
    throw new Error("Use a market symbol such as XLK, EFA or ^STOXX50E");
  if (typeof label !== "string" || !label.trim() || label.length > 80)
    throw new Error("Use a display name of 1–80 characters");
  const ticker = symbol.toUpperCase(),
    id = "asset_" + ticker.toLowerCase().replace(/[^a-z0-9]/g, "_");
  const unlock = await acquireLock(root);
  try {
    const current = await listSymbols(root),
      imports = await listImports(root);
    if (
      [...REGISTRY, ...current, ...imports.map((i) => i.series)].some(
        (s) => s.id === id || (s.provider === "yahoo" && s.symbol === ticker),
      )
    )
      throw new Error(
        "This symbol already exists; select it from available symbols",
      );
    if (current.length >= 30)
      throw new Error("The optional symbol limit is 30");
    const series: SeriesDef = {
      id,
      label: label.trim(),
      symbol: ticker,
      provider: "yahoo",
      unit: "index",
      core: false,
      maxAge: 10,
      availability: "next-day",
      adjusted: true,
    };
    await atomicJson(path.join(root, "symbols.json"), [...current, series]);
    return series;
  } finally {
    await unlock();
  }
}
