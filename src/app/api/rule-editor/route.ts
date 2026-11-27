import { editorInputs, savedRecipes, previewRecipe } from "@/lib/editor-store";
import { localRequest, errorResponse, noStore } from "@/lib/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const [i, saved] = await Promise.all([editorInputs(), savedRecipes()]);
    return Response.json(
      {
        catalog: i.catalog,
        symbols: i.dashboard.registry,
        saved,
        sourceRunId: i.dashboard.runId,
      },
      { headers: noStore },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
export async function POST(request: Request) {
  try {
    localRequest(request);
    const text = await request.text();
    if (text.length > 60000) throw new Error("Rule definition is too large");
    const body = JSON.parse(text);
    if (!["preview", "save"].includes(body.action))
      throw new Error("Choose preview or save");
    return Response.json(
      await previewRecipe(body.recipe, body.action === "save"),
      { headers: noStore },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
