import fs from "node:fs/promises";
import path from "node:path";
import { dataRoot } from "./config";
import { readDashboard, jsonFile, sha256 } from "./storage";
import { parseYahooOhlc } from "./monthly-zone-data";
import { completedMonthlyBars, detectMonthlyZones } from "./monthly-zones";
import {
  MONTHLY_ZONE_CONFIG,
  type MonthlyZonesReport,
  type OhlcBar,
} from "./monthly-zone-types";
import type { RegimeReport, Manifest } from "./regime-types";
export function buildMonthlyZones(
  report: Pick<RegimeReport, "runId" | "rows" | "eligibleSession">,
  daily: OhlcBar[],
  warnings: string[] = [],
): MonthlyZonesReport {
  const months = completedMonthlyBars(daily, report.eligibleSession),
    gaps = months.filter((month) => !month.valid);
  return {
    schema: "monthly-zones-v1",
    sourceRunId: report.runId,
    sourceRowsHash: sha256(JSON.stringify(report.rows)),
    sourceOhlcHash: sha256(JSON.stringify(daily)),
    config: MONTHLY_ZONE_CONFIG,
    historyStart: daily[0]?.date || null,
    asOfSession: report.eligibleSession,
    status: months.some((month) => month.valid) ? "OK" : "UNAVAILABLE",
    warnings: [
      ...warnings,
      ...(gaps.length
        ? [
            `${gaps.length} incomplete OHLC months excluded from pivot/contact evidence.`,
          ]
        : []),
    ],
    snapshots: detectMonthlyZones(months, daily),
  };
}
export async function readMonthlyZones(
  root = dataRoot(),
): Promise<MonthlyZonesReport> {
  const current = await readDashboard(root),
    file = path.join(root, "gold", current.runId, "monthly-zones.json");
  const saved = await jsonFile<MonthlyZonesReport>(file).catch((error) => {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  });
  if (
    saved?.schema === "monthly-zones-v1" &&
    JSON.stringify(saved.config) === JSON.stringify(MONTHLY_ZONE_CONFIG) &&
    saved.sourceRunId === current.runId &&
    saved.sourceRowsHash === sha256(JSON.stringify(current.rows))
  )
    return saved;
  const manifest = await jsonFile<Manifest>(
      path.join(root, "bronze", current.runId, "manifest.json"),
    ),
    source = manifest.sources.find((s) => s.id === "sp500");
  if (!source) throw new Error("No retained S&P 500 source for monthly zones");
  const raw = await fs.readFile(
    path.join(root, "bronze", current.runId, source.file),
    "utf8",
  );
  if (sha256(raw) !== source.sha256)
    throw new Error("Monthly-zone bronze checksum mismatch");
  const { bars, warnings } = parseYahooOhlc(
    raw,
    "^GSPC",
    current.eligibleSession,
  );
  return buildMonthlyZones(current, bars, warnings);
}
