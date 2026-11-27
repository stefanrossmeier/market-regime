import { readDashboard } from "@/lib/storage";
import { errorResponse, noStore } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const dashboard = await readDashboard();
    if (new URL(request.url).searchParams.get("view") === "regime") {
      if (dashboard.timing) {
        dashboard.timing.outcomes = [];
        dashboard.timing.scores = [];
        dashboard.timing.portfolios = [];
      }
      if (dashboard.turns) {
        dashboard.turns.assessments = [];
        dashboard.turns.targets = [];
      }
      dashboard.research = {
        ...dashboard.research,
        signals: [],
        events: [],
        evaluation: [],
      };
    }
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
