export const isoDate = (date: Date) => date.toISOString().slice(0, 10);
export function validDate(s: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s + "T00:00:00Z")) &&
    isoDate(new Date(s + "T00:00:00Z")) === s
  );
}
export function addDays(date: string, n: number) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return isoDate(d);
}
export function businessDays(date: string, n: number) {
  let d = date;
  for (let i = 0; i < n;) {
    d = addDays(d, 1);
    const day = new Date(d + "T00:00:00Z").getUTCDay();
    if (day !== 0 && day !== 6) i++;
  }
  return d;
}
export function ageDays(date: string, cutoff: string) {
  return Math.round((Date.parse(cutoff) - Date.parse(date)) / 86400000);
}
export function nextMonth(period: string) {
  const d = new Date(period + "-01T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + 1);
  return isoDate(d);
}
export function monthEnd(period: string) {
  return addDays(nextMonth(period), -1);
}
export function availableDate(date: string, rule: string) {
  if (rule === "next-day") return addDays(date, 1);
  if (rule === "two-business-days") return businessDays(date, 2);
  if (rule === "monthly") return nextMonth(date.slice(0, 7)).slice(0, 8) + "15";
  return date;
}

export function currentDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: process.env.REGIME_TIME_ZONE || "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
