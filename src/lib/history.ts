import { parse } from "csv-parse/sync";
import type { Observation } from "./types";
import { validDate } from "./dates";
export const GOLD_LINK_DATE = "2017-05-26";
export function parseBoeGold(text: string) {
  const records = parse(text, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    bom: true,
  }) as Record<string, string>[];
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return records.flatMap((row) => {
    const match = /^(\d{2}) ([A-Za-z]{3}) (\d{4})$/.exec(row.DATE || "");
    if (!match) throw new Error("Invalid BoE date");
    const month = months.indexOf(match[2]) + 1,
      date = `${match[3]}-${String(month).padStart(2, "0")}-${match[1]}`;
    if (!validDate(date)) throw new Error("Invalid BoE date");
    const raw = row.XUDLGPD;
    if (!raw || raw === ".") return [];
    const value = Number(raw);
    if (!Number.isFinite(value) || value <= 0)
      throw new Error("Invalid BoE USD gold value");
    return [{ date, value }];
  });
}
/** Forward continuation: never alter historical observations using a future anchor. */
export function linkGoldHistory(
  history: Observation[],
  gld: Observation[],
  linkDate = GOLD_LINK_DATE,
): Observation[] {
  const past = history
    .filter((x) => x.date <= linkDate)
    .map((x) => ({ ...x, source: "Bank of England XUDLGPD" }));
  const spotAnchor = history.find((x) => x.date === linkDate),
    gldAnchor = gld.find((x) => x.date === linkDate),
    later = gld.filter((x) => x.date > linkDate);
  if (!later.length) return past;
  if (!spotAnchor || !gldAnchor)
    throw new Error(
      "Gold continuation requires both historical spot and GLD anchors",
    );
  if (gldAnchor.value <= 0 || spotAnchor.value <= 0)
    throw new Error("Gold anchor must be positive");
  return [
    ...past,
    ...later.map((x) => ({
      ...x,
      value: (spotAnchor.value * x.value) / gldAnchor.value,
      availableDate: [
        x.availableDate,
        spotAnchor.availableDate,
        gldAnchor.availableDate,
      ]
        .sort()
        .at(-1)!,
      source: "Linked gold return index: BoE anchor / GLD continuation",
    })),
  ];
}
