import fs from "node:fs/promises";
import path from "node:path";
import { dataRoot } from "@/lib/config";
import { readDashboard } from "@/lib/storage";
import { errorResponse } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const snapshot = await readDashboard();
    const csv = await fs.readFile(
      path.join(dataRoot(), "gold", snapshot.runId, "features.csv"),
      "utf8",
    );
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="market-regime-features.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return errorResponse(e, 404);
  }
}
