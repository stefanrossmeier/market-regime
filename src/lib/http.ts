export function localRequest(request: Request) {
  const host = request.headers.get("host") || new URL(request.url).host;
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host))
    throw new Error("Localhost access required");
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== host)
    throw new Error("Cross-origin requests are not allowed");
  if (origin && !["http:", "https:"].includes(new URL(origin).protocol))
    throw new Error("Invalid request origin");
}
export function errorResponse(error: unknown, status = 400) {
  return Response.json({ error: (error as Error).message }, { status });
}
export const noStore = { "Cache-Control": "no-store" };
