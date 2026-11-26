import { readDashboard } from "@/lib/storage";
import { errorResponse, noStore } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const dashboard = await readDashboard();
    if (dashboard.timing) {
      dashboard.timing.outcomes = dashboard.timing.outcomes.filter(
        (o) => o.horizon === 63,
      );
      for (const p of dashboard.timing.portfolios)
        p.curve = p.curve.filter(
          (_, i, a) => i % 5 === 0 || i === a.length - 1,
        );
    }
    return Response.json(dashboard, { headers: noStore });
  } catch (e) {
    return errorResponse(e, 404);
  }
}
