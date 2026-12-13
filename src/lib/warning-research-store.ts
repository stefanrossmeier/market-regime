import fs from "node:fs/promises";
import path from "node:path";
import { dataRoot } from "./config";
import { readDashboard, sha256 } from "./storage";
import type { evaluateWarnings } from "./warning-evaluation";
type Evaluation = ReturnType<typeof evaluateWarnings>;
export type WarningPreview = Omit<Evaluation, "events"> & {
  sourceRunId: string;
  generatedAt: string;
  protocolHash: string;
  sourceRowsHash: string;
  events: Omit<Evaluation["events"][number], "outcome" | "excludedReason">[];
};
export async function readWarningPreview(
  root = dataRoot(),
): Promise<WarningPreview> {
  const current = await readDashboard(root),
    text = await fs.readFile(
      path.join(root, "gold", current.runId, "warning-research", "report.json"),
      "utf8",
    ),
    report = JSON.parse(text) as Evaluation & {
      sourceRunId: string;
      generatedAt: string;
      protocolHash: string;
      sourceRowsHash: string;
    };
  if (
    report.sourceRunId !== current.runId ||
    report.sourceRowsHash !== sha256(JSON.stringify(current.rows))
  )
    throw new Error(
      "Warning research does not match the current price/regime snapshot. Run npm run research:warnings again.",
    );
  return {
    ...report,
    events: report.events.map(
      ({ outcome: _outcome, excludedReason: _excludedReason, ...event }) =>
        event,
    ),
  };
}
