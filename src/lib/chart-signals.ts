import path from "node:path";
import { dataRoot } from "./config";
import { readDashboard, jsonFile, sha256 } from "./storage";
import { detectWarnings, WARNING_PROTOCOL } from "./warning-signals";
import { CHART_SIGNALS, type ChartSignals } from "./chart-signal-types";
import type { RegimeReport } from "./regime-types";
export function buildChartSignals(
  report: Pick<RegimeReport, "runId" | "rows">,
): ChartSignals {
  const ids = new Set<string>(CHART_SIGNALS.map((signal) => signal.id));
  return {
    schema: "chart-signals-v1",
    sourceRunId: report.runId,
    sourceRowsHash: sha256(JSON.stringify(report.rows)),
    detectorVersion: WARNING_PROTOCOL.version,
    events: detectWarnings(report.rows).filter((event) => ids.has(event.id)),
  };
}
export async function readChartSignals(
  root = dataRoot(),
): Promise<ChartSignals> {
  const current = await readDashboard(root);
  const saved = await jsonFile<ChartSignals>(
    path.join(root, "gold", current.runId, "chart-signals.json"),
  ).catch((error) => {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  });
  if (
    saved?.schema === "chart-signals-v1" &&
    saved.sourceRunId === current.runId &&
    saved.sourceRowsHash === sha256(JSON.stringify(current.rows)) &&
    saved.detectorVersion === WARNING_PROTOCOL.version
  )
    return saved;
  // Retained snapshots from before markers were enabled need no network or research run.
  return buildChartSignals(current);
}
