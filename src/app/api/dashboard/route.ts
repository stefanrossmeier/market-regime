import { readDashboard } from "@/lib/storage";
import { errorResponse, noStore } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    return Response.json(await readDashboard(), { headers: noStore });
  } catch (e) {
    return errorResponse(e, 404);
  }
}
