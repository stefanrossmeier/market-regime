import { importDataset } from "@/lib/imports";
import { localRequest, errorResponse } from "@/lib/http";
import type { Unit } from "@/lib/types";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    localRequest(request);
    if (Number(request.headers.get("content-length")) > 5.2 * 1024 * 1024)
      throw new Error("Upload exceeds 5MB");
    const form = await request.formData(),
      file = form.get("file");
    if (!(file instanceof File)) throw new Error("Select a CSV file");
    if (file.size > 5 * 1024 * 1024) throw new Error("CSV exceeds 5MB");
    return Response.json(
      await importDataset(
        String(form.get("seriesId") || ""),
        String(form.get("label") || ""),
        String(form.get("unit") || "index") as Unit,
        await file.text(),
      ),
    );
  } catch (e) {
    return errorResponse(e);
  }
}
