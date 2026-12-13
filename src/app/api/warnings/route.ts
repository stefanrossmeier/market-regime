import { readWarningPreview } from "@/lib/warning-research-store";
import { errorResponse, noStore } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    return Response.json(await readWarningPreview(), { headers: noStore });
  } catch (e) {
    return errorResponse(e, 404);
  }
}
