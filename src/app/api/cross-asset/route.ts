import path from "node:path";
import { dataRoot } from "@/lib/config";
import { jsonFile } from "@/lib/storage";
import { validDate } from "@/lib/dates";
import { noStore, errorResponse } from "@/lib/http";
import type { CombinationRow } from "@/lib/combinations";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const date = new URL(request.url).searchParams.get("date");
    if (!date || !validDate(date))
      return Response.json(
        { error: "A valid date is required" },
        { status: 400, headers: noStore },
      );
    const current = await jsonFile<{ runId: string; asOf: string }>(
      path.join(dataRoot(), "current.json"),
    );
    if (!/^[a-zA-Z0-9_-]+$/.test(current.runId))
      throw new Error("Invalid run pointer");
    if (date > current.asOf)
      return Response.json(
        { error: "Date exceeds the recorded cutoff" },
        { status: 400, headers: noStore },
      );
    const rows = await jsonFile<CombinationRow[]>(
      path.join(dataRoot(), "gold", current.runId, "cross-asset-features.json"),
    );
    let l = 0,
      h = rows.length;
    while (l < h) {
      const m = (l + h) >>> 1;
      if (rows[m].date <= date) l = m + 1;
      else h = m;
    }
    return Response.json(
      { requestedDate: date, row: l ? rows[l - 1] : null },
      { headers: noStore },
    );
  } catch (e) {
    return errorResponse(e, 404);
  }
}
