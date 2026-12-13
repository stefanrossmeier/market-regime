import fs from "node:fs/promises";
import path from "node:path";
import { dataRoot } from "@/lib/config";
import { readDashboard } from "@/lib/storage";
import { noStore, errorResponse } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const report = await readDashboard();
    return new Response(
      await fs.readFile(
        path.join(dataRoot(), "gold", report.runId, "regimes.csv"),
        "utf8",
      ),
      {
        headers: {
          ...noStore,
          "Content-Type": "text/csv",
          "Content-Disposition": 'attachment; filename="regimes.csv"',
        },
      },
    );
  } catch (e) {
    return errorResponse(e, 404);
  }
}
