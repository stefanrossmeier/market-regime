import { marketParts, isSession } from "./calendar";
export type Quote = { date: string; value: number };
export function parseYahoo(
  text: string,
  expectedSymbol: string,
  warnings: string[] = [],
): Quote[] {
  const chart = JSON.parse(text).chart;
  if (chart?.error)
    throw new Error(`Yahoo: ${chart.error.description || chart.error.code}`);
  const r = chart?.result?.[0];
  if (r?.meta?.dataGranularity !== "1d" || r?.meta?.symbol !== expectedSymbol)
    throw new Error("Unexpected Yahoo symbol or frequency");
  const ts = r.timestamp,
    closes = r?.indicators?.quote?.[0]?.close;
  if (
    !Array.isArray(ts) ||
    !Array.isArray(closes) ||
    ts.length !== closes.length
  )
    throw new Error("Yahoo response lacks aligned daily closes");
  const seen = new Map<string, number>();
  for (let i = 0; i < ts.length; i++) {
    if (!Number.isFinite(ts[i])) throw new Error("Invalid provider timestamp");
    const date = marketParts(new Date(ts[i] * 1000)).date;
    const value = closes[i];
    if (value == null) continue;
    if (!isSession(date)) {
      warnings.push(
        `Excluded ${expectedSymbol} bar on non-equity session ${date}`,
      );
      continue;
    }
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0)
      throw new Error(`Invalid ${expectedSymbol} close at ${date}`);
    if (seen.has(date) && seen.get(date) !== value)
      throw new Error(`Conflicting duplicate at ${date}`);
    seen.set(date, value);
  }
  if (!seen.size) throw new Error("Yahoo response contains no valid closes");
  return [...seen]
    .map(([date, value]) => ({ date, value }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
export function sourceUrl(symbol: string, cutoff: string) {
  const p1 = Date.parse("1990-01-01T00:00:00Z") / 1000,
    p2 = Math.floor(Date.parse(cutoff) / 1000) + 1;
  return `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${p1}&period2=${p2}&interval=1d`;
}
export async function fetchText(url: string) {
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": "MarketRegimeObservatory/2.0",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(30000),
        cache: "no-store",
      });
      if (!response.ok)
        throw new Error(
          `HTTP ${response.status} from ${new URL(url).hostname}`,
        );
      const text = await response.text();
      if (!text.trim()) throw new Error("Empty provider response");
      return text;
    } catch (e) {
      last = e;
    }
  }
  throw last;
}
