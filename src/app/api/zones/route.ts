import { readMonthlyZones } from "@/lib/monthly-zone-store";
import { noStore, errorResponse } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    return Response.json(await readMonthlyZones(), { headers: noStore });
  } catch (error) {
    return errorResponse(error, 404);
  }
}
