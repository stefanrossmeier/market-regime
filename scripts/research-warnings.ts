import fs from "node:fs/promises";
import path from "node:path";
import { dataRoot, PROJECT_ROOT } from "../src/lib/config";
import { jsonFile, sha256, atomicJson, writeCsv } from "../src/lib/storage";
import type { RegimeReport } from "../src/lib/regime-types";
import {
  detectWarnings,
  WARNING_RULES,
  WARNING_PROTOCOL,
} from "../src/lib/warning-signals";
import { evaluateWarnings } from "../src/lib/warning-evaluation";
async function main() {
  const root = dataRoot(),
    pointer = await jsonFile<{ runId: string }>(
      path.join(root, "current.json"),
    ),
    report = await jsonFile<RegimeReport>(
      path.join(root, "gold", pointer.runId, "dashboard.json"),
    );
  if (report.schema !== "regime-v1")
    throw new Error("A six-regime snapshot is required");
  const protocolText = await fs.readFile(
      path.join(PROJECT_ROOT, "docs/warning-research-protocol.md"),
      "utf8",
    ),
    sourceHash = sha256(JSON.stringify(report.rows)),
    events = detectWarnings(report.rows),
    evaluation = evaluateWarnings(report.rows, events);
  const result = {
    schema: "warning-research-v1",
    generatedAt: new Date().toISOString(),
    sourceRunId: report.runId,
    sourceRowsHash: sourceHash,
    regimeConfigHash: report.configHash,
    protocolHash: sha256(protocolText),
    implementationHash: sha256(
      (
        await Promise.all(
          ["warning-signals.ts", "warning-evaluation.ts"].map((file) =>
            fs.readFile(path.join(PROJECT_ROOT, "src/lib", file), "utf8"),
          ),
        )
      ).join("\n"),
    ),
    definitionHash: sha256(JSON.stringify({ WARNING_PROTOCOL, WARNING_RULES })),
    sources: report.sources,
    ...evaluation,
  };
  const directory = path.join(root, "gold", report.runId, "warning-research");
  await fs.mkdir(directory, { recursive: true });
  await atomicJson(path.join(directory, "report.json"), result);
  await writeCsv(
    path.join(directory, "events.csv"),
    result.events.map((e) => ({
      id: e.id,
      date: e.date,
      availableAt: e.availableAt,
      direction: e.direction,
      regime: e.regime,
      patternStartDate: e.patternStartDate,
      pivotConfirmedAt: e.pivotConfirmedAt,
      matured: !!e.outcome,
      entryDate: e.outcome?.entryDate,
      exitDate: e.outcome?.exitDate,
      hit: e.outcome?.hit,
      signedReturn: e.outcome?.signedReturn,
      turnHit: e.outcome?.turnHit,
      leadSessions: e.outcome?.leadSessions,
      excludedReason: e.excludedReason,
      inputs: JSON.stringify(e.inputs),
    })),
  );
  // Research never republishes current.json or changes any regime output.
  await atomicJson(path.join(root, "reports/warning-research-results.json"), {
    ...result,
    events: undefined,
    auditLocation: path.relative(root, path.join(directory, "events.csv")),
  });
  console.log(
    JSON.stringify(
      {
        sourceRunId: report.runId,
        candidates: result.candidateCount,
        shortlisted: result.shortlisted,
        promising: result.promising,
        results: result.rules.map((r) => ({
          id: r.id,
          shortlisted: r.shortlisted,
          promising: r.promising,
          periods: r.periods.map((p) => ({
            period: p.period,
            n: p.n,
            hit: p.hitRate,
            baseline: p.matchedBaseline,
            lift: p.lift,
            turn: p.turnPrecision,
            recall: p.turnRecall,
            lead: p.medianLeadSessions,
            mean: p.meanSignedReturn,
            CI: p.bootstrapLift95,
          })),
        })),
      },
      null,
      2,
    ),
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
