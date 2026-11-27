import fs from "node:fs/promises";
import path from "node:path";
import { dataRoot, REGISTRY } from "./config";
import { acquireLock, atomicJson, jsonFile, sha256 } from "./storage";
import { parseCsv } from "./sources";

import type { SeriesDef, Unit } from "./types";
export type ImportRecord = {
  series: SeriesDef;
  file: string;
  importedAt: string;
  sha256: string;
};
export async function listImports(root = dataRoot()): Promise<ImportRecord[]> {
  return jsonFile<ImportRecord[]>(
    path.join(root, "imports", "registry.json"),
  ).catch(() => []);
}
export async function importDataset(
  id: string,
  label: string,
  unit: Unit,
  csv: string,
  root = dataRoot(),
) {
  if (!/^[a-z][a-z0-9_]{1,47}$/.test(id) || REGISTRY.some((s) => s.id === id))
    throw new Error(
      "Use a unique optional series ID: 2–48 lowercase letters, digits or underscores; core IDs are reserved",
    );
  if (!label.trim() || label.length > 80)
    throw new Error("Dataset label must have 1–80 characters");
  if (!["index", "usd", "percent", "number"].includes(unit))
    throw new Error("Unsupported unit");
  if (Buffer.byteLength(csv) > 5 * 1024 * 1024)
    throw new Error("CSV exceeds the 5MB limit");
  const values = parseCsv(csv);
  const unlock = await acquireLock(root);
  try {
    const importedAt = new Date().toISOString(),
      filename = `${id}-${Date.now()}-${crypto.randomUUID()}.csv`,
      dir = path.join(root, "imports");
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, filename), csv, { flag: "wx" });
    const record: ImportRecord = {
      series: {
        id,
        label: label.trim(),
        symbol: id,
        provider: "import",
        unit,
        core: false,
        maxAge: 45,
        availability: "same-day",
      },
      file: filename,
      importedAt,
      sha256: sha256(csv),
    };
    if (
      (
        await jsonFile<SeriesDef[]>(path.join(root, "symbols.json")).catch(
          (e: NodeJS.ErrnoException) => {
            if (e.code === "ENOENT") return [];
            throw e;
          },
        )
      ).some((s) => s.id === id)
    )
      throw new Error("Series ID is reserved by a downloaded symbol");
    const current = await listImports(root);
    await atomicJson(path.join(dir, "registry.json"), [
      ...current.filter((x) => x.series.id !== id),
      record,
    ]);
    return {
      id,
      rows: values.length,
      firstDate: values.map((v) => v.date).sort()[0],
      lastDate: values
        .map((v) => v.date)
        .sort()
        .at(-1),
    };
  } finally {
    await unlock();
  }
}
