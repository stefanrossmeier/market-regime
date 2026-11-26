import fs from "node:fs/promises";
import path from "node:path";
import { dataRoot } from "@/lib/config";
import { readDashboard } from "@/lib/storage";
import { errorResponse } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const snapshot = await readDashboard();
    const kind = new URL(request.url).searchParams.get("kind") || "features";
    const timingFiles = [
      "daily-features",
      "turn-targets",
      "turn-scores",
      "turn-orders",
      "turn-contrasts",
      "cross-asset-features",
      "timing-events",
      "timing-outcomes",
      "timing-scores",
      "timing-portfolios",
      "timing-trades",
    ];
    const name = timingFiles.includes(kind)
      ? kind + ".csv"
      : kind === "evaluation"
        ? "signal-evaluation.csv"
        : kind === "events"
          ? "research-events.csv"
          : "features.csv";
    const csv = await fs.readFile(
      path.join(dataRoot(), "gold", snapshot.runId, name),
      "utf8",
    );
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="market-regime-${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return errorResponse(e, 404);
  }
}
