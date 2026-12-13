import path from "node:path";
import { dataRoot } from "@/lib/config";
import { jsonFile } from "@/lib/storage";
import type { UpdateStatus } from "@/lib/regime-types";
import { noStore } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET() {
  const root = dataRoot(),
    status = await jsonFile<UpdateStatus>(
      path.join(root, "update-status.json"),
    ).catch(() => null),
    current = await jsonFile(path.join(root, "current.json")).catch(() => null);
  if (status?.state === "running" && status.pid) {
    try {
      process.kill(status.pid, 0);
    } catch {
      status.state = "error";
      status.error =
        "Update process stopped unexpectedly. The last successful snapshot is retained.";
    }
  }
  return Response.json({ status, current }, { headers: noStore });
}
