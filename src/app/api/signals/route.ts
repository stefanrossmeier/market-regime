import { readChartSignals } from "@/lib/chart-signals";
import { noStore, errorResponse } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    return Response.json(await readChartSignals(), { headers: noStore });
  } catch (error) {
    return errorResponse(error, 404);
  }
}
