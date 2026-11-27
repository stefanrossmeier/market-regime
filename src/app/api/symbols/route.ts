import { addSymbol, listSymbols } from "@/lib/symbols";
import { localRequest, errorResponse, noStore } from "@/lib/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    return Response.json(await listSymbols(), { headers: noStore });
  } catch (e) {
    return errorResponse(e);
  }
}
export async function POST(request: Request) {
  try {
    localRequest(request);
    const text = await request.text();
    if (text.length > 2000) throw new Error("Symbol definition is too large");
    const b = JSON.parse(text);
    return Response.json(await addSymbol(b.symbol, b.label), {
      headers: noStore,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
