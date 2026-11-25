import { parse } from "csv-parse/sync";
import { availableDate, validDate, isoDate } from "./dates";
import type { Observation, SeriesDef } from "./types";

type RawValue = { date: string; value: number };
export function parseCsv(text: string): RawValue[] {
  const rows = parse(text, {
    columns: true,
    skip_empty_lines: true,
    bom: true,
    trim: true,
  }) as Record<string, string>[];
  if (!rows.length) throw new Error("CSV contains no rows");
  const columns = Object.keys(rows[0]);
  const dateCol = columns.find((x) =>
    ["date", "observation_date"].includes(x.toLowerCase()),
  );
  const valueCol = columns.find((x) => x !== dateCol);
  if (!dateCol || !valueCol)
    throw new Error("CSV requires a date column and a numeric value column");
  const values: RawValue[] = [];
  for (const row of rows) {
    const date = row[dateCol]?.slice(0, 10),
      raw = row[valueCol];
    if (!date || !validDate(date))
      throw new Error(`Invalid observation date: ${row[dateCol]}`);
    if (raw == null || raw === "" || raw === "." || raw.toLowerCase() === "nan")
      continue;
    const value = Number(raw);
    if (!Number.isFinite(value))
      throw new Error(`Invalid numeric value at ${date}`);
    values.push({ date, value });
  }
  if (!values.length) throw new Error("CSV contains no finite observations");
  return values;
}
export function parseYahoo(text: string, adjusted = false): RawValue[] {
  const chart = JSON.parse(text).chart;
  if (chart?.error)
    throw new Error(`Yahoo: ${chart.error.description || chart.error.code}`);
  const r = chart?.result?.[0];
  if (r?.meta?.dataGranularity !== "1d")
    throw new Error(
      `Expected daily Yahoo bars, got ${r?.meta?.dataGranularity}`,
    );
  const timestamps = r?.timestamp,
    closes = adjusted
      ? r?.indicators?.adjclose?.[0]?.adjclose
      : r?.indicators?.quote?.[0]?.close;
  if (
    !Array.isArray(timestamps) ||
    !Array.isArray(closes) ||
    timestamps.length !== closes.length
  )
    throw new Error("Yahoo response lacks aligned timestamps and closes");
  const values: RawValue[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const value = closes[i];
    if (value == null) continue;
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0)
      throw new Error("Invalid Yahoo close");
    values.push({ date: isoDate(new Date(timestamps[i] * 1000)), value });
  }
  if (!values.length) throw new Error("Yahoo response contains no prices");
  return values;
}
export function normalize(
  values: RawValue[],
  series: SeriesDef,
  asOf: string,
  firstSeenAt: string | null,
  source: string,
): Observation[] {
  const byDate = new Map<string, Observation>();
  for (const { date, value } of values) {
    if (date > asOf || (series.provider === "yahoo" && date >= asOf)) continue;
    byDate.set(date, {
      seriesId: series.id,
      date,
      value,
      availableDate: availableDate(date, series.availability),
      source,
      firstSeenAt,
    });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}
export function mergeObservations(older: Observation[], newer: Observation[]) {
  return [
    ...new Map([...older, ...newer].map((x) => [x.date, x])).values(),
  ].sort((a, b) => a.date.localeCompare(b.date));
}
export function sourceUrl(series: SeriesDef, asOf: string) {
  if (series.provider === "fred")
    return `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(series.symbol)}`;
  const period1 = Date.parse("1990-01-01T00:00:00Z") / 1000,
    period2 =
      Date.parse(
        (series.id === "gold" && asOf < "2005-01-01" ? "2005-01-01" : asOf) +
          "T00:00:00Z",
      ) / 1000;
  return `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(series.symbol)}?period1=${period1}&period2=${period2}&interval=1d`;
}
export async function fetchText(url: string) {
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": "MarketRegimeObservatory/1.0",
          Accept: "application/json,text/csv,*/*",
        },
        signal: AbortSignal.timeout(30000),
        cache: "no-store",
      });
      if (!response.ok)
        throw new Error(
          `HTTP ${response.status} from ${new URL(url).hostname}`,
        );
      const body = await response.text();
      if (!body.trim()) throw new Error("Empty provider response");
      return body;
    } catch (error) {
      last = error;
      if (attempt < 2)
        await new Promise((resolve) =>
          setTimeout(resolve, 500 * (attempt + 1)),
        );
    }
  }
  throw last;
}
