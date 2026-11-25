import { runHistory } from "@/lib/storage";
import { noStore } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET() {
  return Response.json(await runHistory(), { headers: noStore });
}
