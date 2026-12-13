import { test } from "node:test";
import assert from "node:assert/strict";
import { sessionsBetween, finalizedAt } from "../src/lib/calendar";
import {
  completedMonthlyBars,
  detectMonthlyZones,
  zoneContacts,
  dailyZonePivots,
  dailyZoneContacts,
} from "../src/lib/monthly-zones";
import { monthlyZoneSpans, zonesAt } from "../src/lib/monthly-zone-view";
import { parseYahooOhlc } from "../src/lib/monthly-zone-data";
import type { MonthlyBar, OhlcBar } from "../src/lib/monthly-zone-types";
const month = (
  i: number,
  high: number,
  low: number,
  open = (high + low) / 2,
  close = open,
): MonthlyBar => {
  const d = new Date(Date.UTC(2010, i, 1)),
    period = d.toISOString().slice(0, 7);
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  const session = sessionsBetween(
    period + "-01",
    d.toISOString().slice(0, 10),
  ).at(-1)!;
  return {
    period,
    session,
    availableAt: finalizedAt(session),
    open,
    high,
    low,
    close,
    valid: true,
  };
};
const fixture = () => [
  month(0, 90, 80),
  month(1, 95, 85),
  month(2, 100, 90),
  month(3, 95, 85),
  month(4, 94, 86),
  month(5, 120, 110),
  month(6, 115, 100, 105, 110),
  month(7, 120, 110),
  month(8, 100, 90),
  month(9, 95, 85),
  month(10, 100, 90),
  month(11, 120, 110),
  month(12, 115, 100, 105, 110),
];
test("monthly aggregation excludes an unfinished month and never compresses missing sessions", () => {
  const dates = sessionsBetween("2026-10-01", "2026-12-11"),
    bars: OhlcBar[] = dates.map((date) => ({
      date,
      open: 100,
      high: 110,
      low: 90,
      close: 105,
      availableAt: finalizedAt(date),
    }));
  let months = completedMonthlyBars(bars, "2026-12-11");
  assert.deepEqual(
    months.map((m) => m.period),
    ["2026-10", "2026-11"],
  );
  assert.ok(months.every((m) => m.valid));
  assert.equal(months[0].high, 110);
  assert.equal(months[0].low, 90);
  assert.equal(months[0].close, 105);
  months = completedMonthlyBars(
    bars.filter((b) => b.date !== "2026-10-12"),
    "2026-12-11",
  );
  assert.equal(months[0].valid, false);
  assert.equal(months[1].valid, true);
});
test("distinct monthly contacts require separation and record approach from each side", () => {
  const months = [
    month(0, 100, 90),
    month(1, 100, 90),
    month(2, 120, 110),
    month(3, 115, 100, 105, 110),
    month(4, 120, 110),
    month(5, 100, 90),
  ];
  const contacts = zoneContacts(months, 100);
  assert.equal(contacts.length, 3);
  assert.deepEqual(
    contacts.map((c) => c.side),
    ["BELOW", "ABOVE", "BELOW"],
  );
  assert.equal(
    zoneContacts([month(0, 120, 80, 85, 115)], 100).length,
    0,
    "a pass-through is not an extremum contact",
  );
  const gap = { ...month(1, 100, 90), valid: false };
  assert.equal(
    zoneContacts([month(0, 100, 90), gap, month(2, 100, 90)], 100).length,
    1,
  );
});
test("major monthly turns wait two confirmation months and distinguish repeated-contact evidence", () => {
  const months = fixture(),
    snapshots = detectMonthlyZones(months),
    zone = snapshots[8].zones.find((z) => z.id === "monthly-high-2010-03");
  assert.ok(zone);
  assert.equal(zone.contacts.length, 3);
  assert.equal(zone.kind, "REPEATED");
  const initial = snapshots[5].zones.find((z) => z.id === zone.id)!;
  assert.equal(initial.kind, "MAJOR_SWING");
  assert.ok(initial.contacts.length < 3);
  assert.equal(zone.twoSided, true);
  assert.equal(zone.fromAbove, 1);
  assert.equal(zone.fromBelow, 2);
  assert.equal(zone.knownFrom, months[4].session);
  assert.equal(zone.knownAt, months[4].availableAt);
  assert.equal(zone.lower, 99);
  assert.equal(zone.upper, 101);
  assert.equal(
    snapshots.slice(0, 4).some((s) => s.zones.some((z) => z.id === zone.id)),
    false,
  );
  assert.equal(
    detectMonthlyZones(months.slice(0, 4)).some((s) =>
      s.zones.some((z) => z.id === zone.id),
    ),
    false,
  );
});
test("future months and future corrections cannot alter earlier monthly zone snapshots", () => {
  const months = fixture(),
    all = detectMonthlyZones(months),
    prefix = detectMonthlyZones(months.slice(0, 10));
  assert.deepEqual(all.slice(0, 10), prefix);
  const changed = structuredClone(months);
  changed[11] = month(11, 300, 250);
  changed[12] = month(12, 320, 290);
  assert.deepEqual(detectMonthlyZones(changed).slice(0, 10), prefix);
  assert.throws(
    () => detectMonthlyZones([months[1], months[0]]),
    /chronological/,
  );
});
test("sparse selection is capped, separated, and includes a separately identified recorded high", () => {
  const snapshots = detectMonthlyZones(fixture());
  for (const snapshot of snapshots) {
    assert.ok(snapshot.zones.length <= 5);
    assert.equal(
      snapshot.zones.filter((z) => z.kind === "HISTORY_HIGH").length,
      1,
    );
    assert.ok(
      snapshot.zones
        .filter((z) => z.kind === "REPEATED")
        .every((z) => z.contacts.length >= 3),
    );
  }
  const high = snapshots[0].zones.find((z) => z.kind === "HISTORY_HIGH")!;
  assert.equal(high.center, 90);
  assert.equal(high.knownFrom, fixture()[0].session);
  assert.ok(
    high.contacts.length < 3,
    "recorded high is not misrepresented as a repeated-contact zone",
  );
});
test("current-map zones are continuous and begin before the first hit with a separate confirmation boundary", () => {
  const months = fixture(),
    snapshots = detectMonthlyZones(months),
    dates = sessionsBetween(months[0].session, months.at(-1)!.session),
    spans = monthlyZoneSpans(snapshots, dates),
    id = "monthly-high-2010-03";
  assert.equal(zonesAt(snapshots, "2009-12-31"), null);
  const selected = spans.filter((span) => span.zone.id === id);
  assert.equal(selected.length, 1);
  const span = selected[0],
    firstHit = dates.findIndex((date) => date >= span.zone.contacts[0].session),
    confirmation = dates.findIndex((date) => date >= span.zone.knownFrom);
  assert.equal(span.x1, Math.max(0, firstHit - 5));
  assert.equal(span.knownX, confirmation);
  assert.equal(span.x2, dates.length - 0.5);
  assert.ok(span.x1 < span.knownX);
  assert.equal(
    monthlyZoneSpans(
      snapshots,
      dates.filter((date) => date < months[4].session),
    ).some((span) => span.zone.id === id),
    false,
  );
});

function payload(
  fields: Record<string, (number | null)[]>,
  dates = ["2026-11-30", "2026-12-01"],
) {
  return JSON.stringify({
    chart: {
      result: [
        {
          meta: { symbol: "^GSPC", dataGranularity: "1d" },
          timestamp: dates.map((d) => Date.parse(d + "T14:30:00Z") / 1000),
          indicators: { quote: [fields] },
        },
      ],
    },
  });
}
test("OHLC adapter validates bars, respects final-session cutoff, and never substitutes closes", () => {
  const result = parseYahooOhlc(
    payload({
      open: [100, 100],
      high: [110, 110],
      low: [90, 90],
      close: [105, 105],
    }),
    "^GSPC",
    "2026-11-30",
  );
  assert.equal(result.bars.length, 1);
  assert.equal(result.bars[0].high, 110);
  assert.equal(
    parseYahooOhlc(payload({ close: [105, 105] }), "^GSPC", "2026-12-01").bars
      .length,
    0,
  );
  const invalid = parseYahooOhlc(
    payload({
      open: [100, 100],
      high: [90, 110],
      low: [80, 90],
      close: [105, 105],
    }),
    "^GSPC",
    "2026-12-01",
  );
  assert.equal(invalid.bars.length, 1);
  assert.equal(invalid.warnings.length, 1);
  assert.throws(
    () =>
      parseYahooOhlc(
        payload(
          {
            open: [100, 101],
            high: [110, 110],
            low: [90, 90],
            close: [105, 105],
          },
          ["2026-11-30", "2026-11-30"],
        ),
        "^GSPC",
        "2026-12-01",
      ),
    /Conflicting/,
  );
});

test("monthly extrema retain the exact synthetic wick date and matching daily close", () => {
  const dates = sessionsBetween("2010-03-01", "2010-03-31"),
    daily: OhlcBar[] = dates.map((date) => ({
      date,
      open: 100,
      high: 110,
      low: 95,
      close: 105,
      availableAt: finalizedAt(date),
    }));
  const index = daily.findIndex((bar) => bar.date === "2010-03-08");
  daily[index] = { ...daily[index], low: 90, close: 102.5 };
  const monthly = completedMonthlyBars(daily, "2010-03-31")[0];
  assert.equal(monthly.lowSession, "2010-03-08");
  assert.equal(monthly.low, 90);
  assert.equal(monthly.lowClose, 102.5);
});
test("daily contacts have exact source wick values, delayed confirmation, and no plateau overcounting", () => {
  const dates = sessionsBetween("2025-01-02", "2025-04-30"),
    daily: OhlcBar[] = dates.map((date) => ({
      date,
      open: 110,
      high: 112,
      low: 108,
      close: 110,
      availableAt: finalizedAt(date),
    }));
  for (const i of [10, 35, 60])
    daily[i] = { ...daily[i], low: 100, close: 109 };
  const points = dailyZonePivots(daily),
    contacts = dailyZoneContacts(daily, points, 100, dates.at(-1)!);
  assert.equal(contacts.length, 3);
  assert.deepEqual(
    contacts.map((c) => c.session),
    [dates[10], dates[35], dates[60]],
  );
  for (const contact of contacts) {
    const source = daily.find((bar) => bar.date === contact.session)!;
    assert.equal(contact.price, source.low);
    assert.equal(contact.close, source.close);
    assert.ok(contact.confirmedSession > contact.session);
  }
  assert.equal(
    dailyZoneContacts(daily, points, 100, dates[62]).length,
    2,
    "last pivot is not known until its third following session",
  );
  const prefix = daily.slice(0, 50);
  assert.deepEqual(
    dailyZoneContacts(daily, points, 100, prefix.at(-1)!.date),
    dailyZoneContacts(
      prefix,
      dailyZonePivots(prefix),
      100,
      prefix.at(-1)!.date,
    ),
  );
  const flat = daily.map((bar) => ({
    ...bar,
    open: 100,
    high: 100.5,
    low: 99.5,
    close: 100,
  }));
  assert.equal(
    dailyZoneContacts(flat, dailyZonePivots(flat), 100, dates.at(-1)!).length,
    0,
  );
});
test("adding or changing future daily bars cannot change monthly snapshots at an earlier cutoff", () => {
  const dates = sessionsBetween("2018-01-02", "2022-12-30"),
    daily: OhlcBar[] = dates.map((date, i) => {
      const close = 100 + Math.sin(i / 30) * 15;
      return {
        date,
        open: close,
        high: close + 2,
        low: close - 2,
        close,
        availableAt: finalizedAt(date),
      };
    }),
    cutoff = "2020-12-31";
  const allMonths = completedMonthlyBars(daily, dates.at(-1)!),
    all = detectMonthlyZones(allMonths, daily),
    prefix = daily.filter((bar) => bar.date <= cutoff),
    expected = detectMonthlyZones(completedMonthlyBars(prefix, cutoff), prefix);
  assert.deepEqual(
    all.filter((snapshot) => snapshot.session <= cutoff),
    expected,
  );
  const changed = daily.map((bar) =>
    bar.date > cutoff
      ? {
          ...bar,
          open: bar.open * 2,
          high: bar.high * 2,
          low: bar.low * 2,
          close: bar.close * 2,
        }
      : bar,
  );
  assert.deepEqual(
    detectMonthlyZones(
      completedMonthlyBars(changed, dates.at(-1)!),
      changed,
    ).filter((snapshot) => snapshot.session <= cutoff),
    expected,
  );
});

test("synthetic remarkable troughs qualify without three contacts after monthly confirmation", () => {
  // Invented candles exercise wick anchoring and both shallow/deep reversal geometry.
  const cases = [
    {
      start: 0,
      highs: [120, 115, 110, 117, 123],
      lows: [110, 105, 90, 109, 115],
      date: "2010-03-08",
    },
    {
      start: 6,
      highs: [140, 138, 130, 144, 152],
      lows: [132, 130, 120, 128, 139],
      date: "2010-09-20",
    },
  ].map(({ start, highs, lows, date }) => {
    const bars = highs.map((high, i) => month(start + i, high, lows[i]));
    bars[2] = { ...bars[2], lowSession: date, lowClose: lows[2] + 2 };
    return { bars, anchor: bars[2].period, date };
  });
  for (const fixture of cases) {
    const snapshots = detectMonthlyZones(fixture.bars),
      zone = snapshots
        .at(-1)!
        .zones.find((z) => z.id === `monthly-low-${fixture.anchor}`);
    assert.ok(zone);
    assert.equal(zone.anchorSession, fixture.date);
    assert.equal(zone.kind, "MAJOR_SWING");
    assert.ok(zone.contacts.length < 3);
    assert.ok(
      zone.contacts.some(
        (contact) =>
          contact.session === fixture.date && contact.price === zone.center,
      ),
    );
    assert.equal(zone.knownFrom, fixture.bars.at(-1)!.session);
    assert.equal(
      detectMonthlyZones(fixture.bars.slice(0, -1)).some((snapshot) =>
        snapshot.zones.some((z) => z.id === zone.id),
      ),
      false,
    );
  }
});

test("temporal dominance measures reach to the nearest more-extreme monthly terrain in both directions", async () => {
  const { monthlyDominance } = await import("../src/lib/monthly-dominance");
  const highs = [120, 95, 98, 100, 96, 97, 105],
    months = highs.map((high, i) => month(i, high, high - 10));
  const d = monthlyDominance(months, months[3].period, "BELOW", 100);
  assert.equal(d.leftMonths, 2);
  assert.equal(d.rightMonths, 2);
  assert.equal(d.radiusMonths, 2);
  assert.equal(d.spanMonths, 5);
  assert.equal(d.nearestMoreExtremeBefore, months[0].period);
  assert.equal(d.nearestMoreExtremeAfter, months[6].period);
  const inverse = months.map((bar) => ({
      ...bar,
      open: 300 - bar.open,
      close: 300 - bar.close,
      high: 300 - bar.low,
      low: 300 - bar.high,
    })),
    low = monthlyDominance(inverse, inverse[3].period, "ABOVE", 200);
  assert.equal(low.radiusMonths, d.radiusMonths);
  assert.equal(low.spanMonths, d.spanMonths);
  const partial = monthlyDominance(
    months.slice(0, 5),
    months[3].period,
    "BELOW",
    100,
  );
  assert.equal(partial.rightMonths, 1);
  assert.equal(partial.rightBoundary, "AS_OF");
  assert.equal(partial.nearestMoreExtremeAfter, null);
  const gap = structuredClone(months);
  gap[2].valid = false;
  assert.equal(
    monthlyDominance(gap, months[3].period, "BELOW", 100).leftMonths,
    0,
  );
  assert.equal(
    monthlyDominance(gap, months[3].period, "BELOW", 100).leftBoundary,
    "DATA_GAP",
  );
});
test("high dominance is an independent qualification path without three contacts or a large price excursion", () => {
  const months = Array.from({ length: 16 }, (_, i) =>
    i === 0
      ? month(i, 200, 100)
      : i === 8
        ? month(i, 100, 94)
        : month(i, 99, 94),
  );
  const snapshots = detectMonthlyZones(months),
    id = `monthly-high-${months[8].period}`,
    qualified = snapshots[14].zones.find((zone) => zone.id === id);
  assert.ok(qualified);
  assert.equal(qualified.kind, "MAJOR_SWING");
  assert.ok(qualified.contacts.length < 3);
  assert.ok(qualified.reversalProminence < 0.1);
  assert.ok(qualified.qualificationReasons.includes("DOMINANCE"));
  assert.equal(qualified.dominance.radiusMonths, 6);
  assert.equal(qualified.knownFrom, months[14].session);
  assert.equal(
    snapshots.slice(0, 14).some((s) => s.zones.some((z) => z.id === id)),
    false,
  );
});
test("a remarkable local high can qualify from price prominence with only one contact", () => {
  const months = [
      month(0, 100, 95),
      month(1, 104, 99),
      month(2, 110, 104),
      month(3, 108, 104),
      month(4, 107, 103),
      month(5, 140, 130),
    ],
    snapshots = detectMonthlyZones(months),
    zone = snapshots
      .at(-1)!
      .zones.find((z) => z.id === `monthly-high-${months[2].period}`);
  assert.ok(zone);
  assert.equal(zone.kind, "MAJOR_SWING");
  assert.ok(zone.contacts.length < 3);
  assert.ok(zone.qualificationReasons.includes("PROMINENCE"));
  assert.ok(zone.dominance.radiusMonths < 6);
});

test("historical dominance preserves a distant landmark beyond three years and below today's active price window", () => {
  const months = Array.from({ length: 110 }, (_, i) =>
    i === 0
      ? month(i, 200, 100)
      : i === 40
        ? month(i, 100, 94)
        : i === 80
          ? month(i, 101.2, 95)
          : i >= 100
            ? month(i, 400, 390)
            : month(i, 99, 94),
  );
  const snapshots = detectMonthlyZones(months),
    id = `monthly-high-${months[40].period}`,
    zone = snapshots.at(-1)!.zones.find((z) => z.id === id);
  assert.ok(zone?.historical);
  assert.ok(
    zone.notableExtrema?.some(
      (point) => point.session === months[80].session && point.price === 101.2,
    ),
  );
  assert.ok(zone.center < months.at(-1)!.close * 0.5);
  assert.ok(zone.dominance.radiusMonths >= 24);
  assert.equal(zone.knownFrom, months[64].session);
  assert.equal(zone.lower, zone.center * 0.985);
  assert.equal(zone.upper, zone.center * 1.015);
  assert.ok(
    !snapshots
      .slice(0, 64)
      .some((s) => s.zones.some((z) => z.id === id && z.historical)),
  );
  const extended = detectMonthlyZones([
    ...months,
    ...Array.from({ length: 5 }, (_, i) => month(110 + i, 500, 450)),
  ]);
  assert.deepEqual(extended.slice(0, snapshots.length), snapshots);
});
