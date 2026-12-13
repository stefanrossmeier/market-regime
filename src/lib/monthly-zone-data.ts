import { finalizedAt, isSession, marketParts } from "./calendar";
import type { OhlcBar } from "./monthly-zone-types";
export function parseYahooOhlc(
  text: string,
  symbol: string,
  asOfSession: string,
): { bars: OhlcBar[]; warnings: string[] } {
  const r = JSON.parse(text).chart?.result?.[0],
    quote = r?.indicators?.quote?.[0];
  if (r?.meta?.symbol !== symbol || r?.meta?.dataGranularity !== "1d")
    throw new Error("Unexpected monthly-zone source symbol or interval");
  const fields = ["open", "high", "low", "close"] as const;
  if (
    !Array.isArray(r.timestamp) ||
    fields.some(
      (field) =>
        !Array.isArray(quote?.[field]) ||
        quote[field].length !== r.timestamp.length,
    )
  )
    return {
      bars: [],
      warnings: [
        "Daily OHLC is unavailable; monthly zones are not inferred from closing prices.",
      ],
    };
  const byDate = new Map<string, OhlcBar>(),
    warnings: string[] = [];
  for (let i = 0; i < r.timestamp.length; i++) {
    if (!Number.isFinite(r.timestamp[i]))
      throw new Error("Invalid OHLC timestamp");
    const date = marketParts(new Date(r.timestamp[i] * 1000)).date;
    if (date > asOfSession || !isSession(date)) continue;
    const [open, high, low, close] = fields.map((field) => quote[field][i]);
    if ([open, high, low, close].some((value) => value == null)) continue;
    if (
      ![open, high, low, close].every(
        (value) =>
          typeof value === "number" && Number.isFinite(value) && value > 0,
      ) ||
      low > Math.min(open, close) ||
      high < Math.max(open, close) ||
      low > high
    ) {
      warnings.push(
        `Invalid daily OHLC at ${date}; monthly evidence remains unavailable for that month.`,
      );
      continue;
    }
    const bar = {
        date,
        open,
        high,
        low,
        close,
        availableAt: finalizedAt(date),
      },
      previous = byDate.get(date);
    if (previous && fields.some((field) => previous[field] !== bar[field]))
      throw new Error(`Conflicting daily OHLC at ${date}`);
    byDate.set(date, bar);
  }
  return {
    bars: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)),
    warnings,
  };
}
