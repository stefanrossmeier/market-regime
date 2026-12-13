import { addDays, validDate } from "./dates";
// NYSE regular daily-session calendar, supported from 1990. Reviewed against
// https://www.nyse.com/markets/hours-calendars . New exceptional closures require updates.
const day = (s: string) => new Date(s + "T12:00:00Z").getUTCDay();
const date = (y: number, m: number, d: number) =>
  `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
function nth(y: number, m: number, w: number, n: number) {
  let d = date(y, m, 1);
  while (day(d) !== w) d = addDays(d, 1);
  return addDays(d, 7 * (n - 1));
}
function last(y: number, m: number, w: number) {
  let d = addDays(m === 12 ? date(y + 1, 1, 1) : date(y, m + 1, 1), -1);
  while (day(d) !== w) d = addDays(d, -1);
  return d;
}
function observed(d: string) {
  return day(d) === 6 ? addDays(d, -1) : day(d) === 0 ? addDays(d, 1) : d;
}
function easter(y: number) {
  const a = y % 19,
    b = Math.floor(y / 100),
    c = y % 100,
    d = Math.floor(b / 4),
    e = b % 4,
    f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4),
    k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7,
    m = Math.floor((a + 11 * h + 22 * l) / 451),
    v = h + l - 7 * m + 114;
  return date(y, Math.floor(v / 31), (v % 31) + 1);
}
const exceptional = new Set([
  "1994-04-27",
  "2001-09-11",
  "2001-09-12",
  "2001-09-13",
  "2001-09-14",
  "2004-06-11",
  "2007-01-02",
  "2012-10-29",
  "2012-10-30",
  "2018-12-05",
  "2025-01-09",
]);
const cache = new Map<number, Set<string>>();
function holidays(y: number) {
  if (cache.has(y)) return cache.get(y)!;
  const h = new Set([
    day(date(y, 1, 1)) === 0 ? date(y, 1, 2) : date(y, 1, 1),
    nth(y, 2, 1, 3),
    addDays(easter(y), -2),
    last(y, 5, 1),
    observed(date(y, 7, 4)),
    nth(y, 9, 1, 1),
    nth(y, 11, 4, 4),
    observed(date(y, 12, 25)),
  ]);
  // NYSE does not observe a Saturday New Year on the preceding Friday.
  if (y >= 1998) h.add(nth(y, 1, 1, 3));
  if (y >= 2022) h.add(observed(date(y, 6, 19)));
  cache.set(y, h);
  return h;
}
export function isSession(d: string) {
  if (!validDate(d) || d < "1990-01-01") return false;
  return (
    day(d) !== 0 &&
    day(d) !== 6 &&
    !holidays(Number(d.slice(0, 4))).has(d) &&
    !exceptional.has(d)
  );
}
export function sessionsBetween(start: string, end: string) {
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1))
    if (isSession(d)) out.push(d);
  return out;
}
export function marketParts(at: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    hour: Number(p.hour),
    minute: Number(p.minute),
  };
}
// Conservative shared provider policy: consider both daily bars final at 18:00 ET,
// including early-close days. No claim of independently verified publication times.
export function finalizedAt(session: string) {
  const offset =
    marketParts(new Date(session + "T22:00:00Z")).hour === 18 ? 4 : 5;
  return `${session}T${18 + offset}:00:00.000Z`;
}
export function latestEligibleSession(cutoff: string) {
  const at = new Date(cutoff);
  if (!Number.isFinite(at.getTime()))
    throw new Error("Invalid calculation cutoff");
  const p = marketParts(at);
  let d = p.date;
  if (!isSession(d) || p.hour < 18) d = addDays(d, -1);
  while (!isSession(d)) {
    if (d < "1990-01-01") throw new Error("Calendar supports 1990 onward");
    d = addDays(d, -1);
  }
  return d;
}
