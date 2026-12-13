import {
  MONTHLY_ZONE_CONFIG as C,
  type OhlcBar,
  type MonthlyBar,
  type MonthlyZone,
  type ZoneContact,
  type ZoneSnapshot,
} from "./monthly-zone-types";
import { monthlyDominance } from "./monthly-dominance";
import { addDays, validDate } from "./dates";
import { sessionsBetween } from "./calendar";
const nextMonth = (period: string) => {
  const d = new Date(period + "-01T12:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 7);
};
export function completedMonthlyBars(
  daily: OhlcBar[],
  asOfSession: string,
): MonthlyBar[] {
  if (!validDate(asOfSession)) throw new Error("Invalid zone cutoff");
  const eligible = daily
    .filter((bar) => bar.date <= asOfSession)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!eligible.length) return [];
  const byDate = new Map(eligible.map((bar) => [bar.date, bar])),
    out: MonthlyBar[] = [];
  for (
    let period = eligible[0].date.slice(0, 7);
    period <= asOfSession.slice(0, 7);
    period = nextMonth(period)
  ) {
    const expected = sessionsBetween(
        period + "-01",
        addDays(nextMonth(period) + "-01", -1),
      ),
      session = expected.at(-1)!;
    if (!session || session > asOfSession) continue;
    const bars = expected.map((date) => byDate.get(date));
    const valid = bars.every(
      (bar) =>
        bar &&
        [bar.open, bar.high, bar.low, bar.close].every(
          (value) => Number.isFinite(value) && value > 0,
        ) &&
        bar.low <= Math.min(bar.open, bar.close) &&
        bar.high >= Math.max(bar.open, bar.close) &&
        bar.low <= bar.high,
    );
    const actual = bars.filter((bar): bar is OhlcBar => !!bar);
    const highBar = actual.reduce<OhlcBar | undefined>(
        (best, bar) => (!best || bar.high > best.high ? bar : best),
        undefined,
      ),
      lowBar = actual.reduce<OhlcBar | undefined>(
        (best, bar) => (!best || bar.low < best.low ? bar : best),
        undefined,
      );
    out.push({
      period,
      session,
      availableAt: actual.at(-1)?.availableAt || "",
      open: actual[0]?.open ?? NaN,
      high: actual.length ? Math.max(...actual.map((bar) => bar.high)) : NaN,
      low: actual.length ? Math.min(...actual.map((bar) => bar.low)) : NaN,
      close: actual.at(-1)?.close ?? NaN,
      valid,
      highSession: highBar?.date,
      lowSession: lowBar?.date,
      highClose: highBar?.close,
      lowClose: lowBar?.close,
    });
  }
  return out;
}
export function zoneContacts(
  months: MonthlyBar[],
  center: number,
  halfWidth: number = C.halfWidth,
): ZoneContact[] {
  const lower = center * (1 - halfWidth),
    upper = center * (1 + halfWidth),
    contacts: ZoneContact[] = [];
  let previousTouch = false;
  for (const bar of months) {
    if (!bar.valid) {
      previousTouch = true;
      continue;
    }
    const above =
      bar.low >= lower &&
      bar.low <= upper &&
      Math.max(bar.open, bar.close) > upper;
    const below =
      bar.high >= lower &&
      bar.high <= upper &&
      Math.min(bar.open, bar.close) < lower;
    const touch = above || below;
    // Adjacent touching months are one encounter, not several independent tests.
    if (touch) {
      const contact: ZoneContact = {
        period: bar.period,
        session: above
          ? bar.lowSession || bar.session
          : bar.highSession || bar.session,
        side: above ? "ABOVE" : "BELOW",
        price: above ? bar.low : bar.high,
        close: above
          ? (bar.lowClose ?? bar.close)
          : (bar.highClose ?? bar.close),
        extremum: above ? "LOW" : "HIGH",
        confirmedSession: bar.session,
      };
      if (!previousTouch) contacts.push(contact);
      else if (
        contacts.length &&
        Math.abs(Math.log(contact.price / center)) <=
          Math.abs(Math.log(contacts.at(-1)!.price / center))
      )
        contacts[contacts.length - 1] = contact;
    }
    previousTouch = touch;
  }
  return contacts;
}
type Candidate = {
  id: string;
  center: number;
  anchorPeriod: string;
  anchorSession: string;
  anchorClose: number;
  side: "ABOVE" | "BELOW";
  confirmedSession: string;
  confirmedAt: string;
  prominence: number;
  reversalProminence?: number;
  knownFrom?: string;
  knownAt?: string;
};
function makeZone(
  candidate: Candidate,
  months: MonthlyBar[],
  current: MonthlyBar,
  kind: MonthlyZone["kind"],
  contactsOverride?: ZoneContact[],
  halfWidth: number = C.halfWidth,
): MonthlyZone {
  const contacts =
      contactsOverride || zoneContacts(months, candidate.center, halfWidth),
    fromAbove = contacts.filter((c) => c.side === "ABOVE").length,
    fromBelow = contacts.filter((c) => c.side === "BELOW").length;
  const age = contacts.length
    ? Number(current.period.slice(0, 4)) * 12 +
      Number(current.period.slice(5)) -
      Number(contacts.at(-1)!.period.slice(0, 4)) * 12 -
      Number(contacts.at(-1)!.period.slice(5))
    : 999;
  const distance = Math.abs(Math.log(current.close / candidate.center));
  const dominance = monthlyDominance(
    months,
    candidate.anchorPeriod,
    candidate.side,
    candidate.center,
  );
  return {
    id: candidate.id,
    timeframe: "MONTHLY",
    kind,
    center: candidate.center,
    lower: candidate.center * (1 - halfWidth),
    upper: candidate.center * (1 + halfWidth),
    anchorPeriod: candidate.anchorPeriod,
    anchorSession: candidate.anchorSession,
    anchorPrice: candidate.center,
    knownFrom: candidate.knownFrom || candidate.confirmedSession,
    knownAt: candidate.knownAt || candidate.confirmedAt,
    contacts,
    fromAbove,
    fromBelow,
    twoSided: fromAbove > 0 && fromBelow > 0,
    prominence: candidate.prominence,
    reversalProminence: candidate.reversalProminence ?? candidate.prominence,
    dominance,
    qualificationReasons: kind === "HISTORY_HIGH" ? ["HISTORY_HIGH"] : [],
    score:
      Math.min(contacts.length, 8) +
      (fromAbove > 0 && fromBelow > 0 ? 3 : 0) +
      Math.min(candidate.prominence, 0.5) * 12 +
      4 * Math.exp(-age / 18) -
      distance * 10 +
      Math.min(dominance.radiusMonths, 24) / 6,
  };
}
type DailyPoint = ZoneContact & { index: number };
export function dailyZonePivots(daily: OhlcBar[]): DailyPoint[] {
  const points: DailyPoint[] = [];
  const n = C.dailyPivotSessions;
  for (let i = n; i < daily.length - n; i++) {
    const window = daily.slice(i - n, i + n + 1);
    if (
      sessionsBetween(window[0].date, window.at(-1)!.date).length !==
      window.length
    )
      continue;
    const bar = daily[i],
      others = window.filter((_, index) => index !== n);
    for (const extremum of ["HIGH", "LOW"] as const) {
      const price = extremum === "HIGH" ? bar.high : bar.low;
      if (
        others.every((other) =>
          extremum === "HIGH" ? price > other.high : price < other.low,
        )
      )
        points.push({
          index: i,
          period: bar.date.slice(0, 7),
          session: bar.date,
          price,
          close: bar.close,
          extremum,
          side: extremum === "LOW" ? "ABOVE" : "BELOW",
          confirmedSession: daily[i + n].date,
        });
    }
  }
  return points.sort(
    (a, b) => a.index - b.index || a.extremum.localeCompare(b.extremum),
  );
}
export function dailyZoneContacts(
  daily: OhlcBar[],
  points: DailyPoint[],
  center: number,
  cutoff: string,
  anchor?: {
    session: string;
    price: number;
    close: number;
    side: "ABOVE" | "BELOW";
    confirmedSession: string;
  },
  halfWidth: number = C.halfWidth,
): ZoneContact[] {
  const lower = center * (1 - halfWidth),
    upper = center * (1 + halfWidth);
  const eligible = points.filter(
    (point) =>
      point.confirmedSession <= cutoff &&
      point.price >= lower &&
      point.price <= upper,
  );
  if (
    anchor &&
    anchor.confirmedSession <= cutoff &&
    !eligible.some(
      (p) => p.session === anchor.session && p.side === anchor.side,
    )
  ) {
    const index = daily.findIndex((bar) => bar.date === anchor.session);
    if (index >= 0)
      eligible.push({
        ...anchor,
        index,
        period: anchor.session.slice(0, 7),
        extremum: anchor.side === "ABOVE" ? "LOW" : "HIGH",
      });
  }
  eligible.sort(
    (a, b) => a.index - b.index || a.extremum.localeCompare(b.extremum),
  );
  const contacts: DailyPoint[] = [];
  for (const point of eligible) {
    const last = contacts.at(-1);
    let departure = 0,
      left = false;
    if (last)
      for (let i = last.index + 1; i < point.index; i++) {
        const bar = daily[i];
        departure = bar.high < lower || bar.low > upper ? departure + 1 : 0;
        if (departure >= C.departureSessions) {
          left = true;
          break;
        }
      }
    if (
      !last ||
      (point.index - last.index >= C.minimumContactSeparation && left)
    )
      contacts.push(point);
    else if (
      Math.abs(Math.log(point.price / center)) <
      Math.abs(Math.log(last.price / center))
    )
      contacts[contacts.length - 1] = point;
  }
  return contacts.map(({ index: _index, ...point }) => point);
}
export function detectMonthlyZones(
  months: MonthlyBar[],
  daily?: OhlcBar[],
): ZoneSnapshot[] {
  if (
    months.some(
      (month, index) => index > 0 && month.period <= months[index - 1].period,
    )
  )
    throw new Error("Monthly bars must be unique and chronological");
  const candidates: Candidate[] = [],
    snapshots: ZoneSnapshot[] = [],
    historicalKnown = new Map<
      string,
      { session: string; availableAt: string }
    >();
  const dailyPoints = daily ? dailyZonePivots(daily) : undefined;
  let record: {
    price: number;
    period: string;
    session: string;
    close: number;
    knownFrom: string;
    knownAt: string;
  } | null = null;
  for (let i = 0; i < months.length; i++) {
    const current = months[i];
    if (!current.valid) continue;
    if (!record || current.high > record.price)
      record = {
        price: current.high,
        period: current.period,
        session: current.highSession || current.session,
        close: current.highClose ?? current.close,
        knownFrom: current.session,
        knownAt: current.availableAt,
      };
    const pivot = i - C.pivotMonths;
    if (pivot >= C.pivotMonths) {
      const window = months.slice(pivot - C.pivotMonths, i + 1),
        bar = months[pivot];
      if (window.every((m) => m.valid)) {
        const left = window.slice(0, C.pivotMonths),
          right = window.slice(C.pivotMonths + 1),
          other = [...left, ...right];
        const highProminence = Math.min(
          bar.high / Math.min(...left.map((m) => m.low)) - 1,
          bar.high / Math.min(...right.map((m) => m.low)) - 1,
        );
        const lowProminence = Math.min(
          Math.max(...left.map((m) => m.high)) / bar.low - 1,
          Math.max(...right.map((m) => m.high)) / bar.low - 1,
        );
        if (
          other.every((m) => bar.high > m.high) &&
          highProminence >= C.minimumProminence
        )
          candidates.push({
            id: `monthly-high-${bar.period}`,
            center: bar.high,
            anchorPeriod: bar.period,
            anchorSession: bar.highSession || bar.session,
            anchorClose: bar.highClose ?? bar.close,
            side: "BELOW",
            confirmedSession: current.session,
            confirmedAt: current.availableAt,
            prominence: highProminence,
            reversalProminence: Math.max(
              bar.high / Math.min(...left.map((m) => m.low)) - 1,
              bar.high / Math.min(...right.map((m) => m.low)) - 1,
            ),
          });
        if (
          other.every((m) => bar.low < m.low) &&
          lowProminence >= C.minimumProminence
        )
          candidates.push({
            id: `monthly-low-${bar.period}`,
            center: bar.low,
            anchorPeriod: bar.period,
            anchorSession: bar.lowSession || bar.session,
            anchorClose: bar.lowClose ?? bar.close,
            side: "ABOVE",
            confirmedSession: current.session,
            confirmedAt: current.availableAt,
            prominence: lowProminence,
            reversalProminence: Math.max(
              Math.max(...left.map((m) => m.high)) / bar.low - 1,
              Math.max(...right.map((m) => m.high)) / bar.low - 1,
            ),
          });
      }
    }
    const prefix = months.slice(0, i + 1),
      qualified: MonthlyZone[] = [],
      historical: MonthlyZone[] = [];
    const contactsFor = (
      candidate: Candidate,
      halfWidth: number = C.halfWidth,
    ) => {
      if (!daily || !dailyPoints) return undefined;
      const points: DailyPoint[] = [...dailyPoints];
      // A confirmed monthly anchor remains genuine evidence even when its
      // daily high is a plateau and therefore not a strict three-day pivot.
      if (halfWidth === C.historicalHalfWidth)
        for (const other of candidates) {
          if (other.confirmedSession > current.session) continue;
          const index = daily.findIndex(
            (bar) => bar.date === other.anchorSession,
          );
          if (index >= 0)
            points.push({
              index,
              period: other.anchorPeriod,
              session: other.anchorSession,
              price: other.center,
              close: other.anchorClose,
              side: other.side,
              extremum: other.side === "ABOVE" ? "LOW" : "HIGH",
              confirmedSession: other.confirmedSession,
            });
        }
      return dailyZoneContacts(
        daily,
        points,
        candidate.center,
        current.session,
        {
          session: candidate.anchorSession,
          price: candidate.center,
          close: candidate.anchorClose,
          side: candidate.side,
          confirmedSession: candidate.confirmedSession,
        },
        halfWidth,
      );
    };
    for (const candidate of candidates) {
      const contacts = contactsFor(candidate),
        zone = makeZone(candidate, prefix, current, "REPEATED", contacts);
      const major =
        zone.reversalProminence >= C.majorSwingProminence ||
        zone.dominance.radiusMonths >= C.minimumDominanceMonths;
      if (zone.contacts.length < C.minimumContacts && !major) continue;
      zone.kind =
        zone.contacts.length >= C.minimumContacts ? "REPEATED" : "MAJOR_SWING";
      zone.qualificationReasons = [
        ...(zone.contacts.length >= C.minimumContacts ? ["RETESTS"] : []),
        ...(zone.reversalProminence >= C.majorSwingProminence
          ? ["PROMINENCE"]
          : []),
        ...(zone.dominance.radiusMonths >= C.minimumDominanceMonths
          ? ["DOMINANCE"]
          : []),
      ];
      if (!candidate.knownFrom) {
        candidate.knownFrom = current.session;
        candidate.knownAt = current.availableAt;
        zone.knownFrom = current.session;
        zone.knownAt = current.availableAt;
      }
      if (zone.dominance.radiusMonths >= C.minimumHistoricalDominanceMonths) {
        if (!historicalKnown.has(candidate.id))
          historicalKnown.set(candidate.id, current);
        const known = historicalKnown.get(candidate.id)!;
        const landmark = makeZone(
          candidate,
          prefix,
          current,
          "MAJOR_SWING",
          contactsFor(candidate, C.historicalHalfWidth),
          C.historicalHalfWidth,
        );
        landmark.historical = true;
        landmark.notableExtrema = candidates
          .filter(
            (other) =>
              other.confirmedSession <= current.session &&
              other.center >= landmark.lower &&
              other.center <= landmark.upper,
          )
          .map((other) => ({
            period: other.anchorPeriod,
            session: other.anchorSession,
            side: other.side,
            price: other.center,
            close: other.anchorClose,
            extremum: other.side === "ABOVE" ? "LOW" : "HIGH",
            confirmedSession: other.confirmedSession,
          }));
        landmark.knownFrom = known.session;
        landmark.knownAt = known.availableAt;
        landmark.qualificationReasons = ["HISTORICAL_DOMINANCE"];
        historical.push(landmark);
      }
      const lastContact = zone.contacts.at(-1),
        contactAge = lastContact
          ? (Number(current.period.slice(0, 4)) -
              Number(lastContact.period.slice(0, 4))) *
              12 +
            Number(current.period.slice(5)) -
            Number(lastContact.period.slice(5))
          : Infinity;
      const ratio = zone.center / current.close;
      if (
        ratio >= C.minimumPriceRatio &&
        ratio <= C.maximumPriceRatio &&
        (zone.dominance.radiusMonths >= C.minimumDominanceMonths ||
          contactAge <= C.maximumContactAgeMonths)
      )
        qualified.push(zone);
    }
    qualified.sort(
      (a, b) =>
        b.score - a.score ||
        b.anchorPeriod.localeCompare(a.anchorPeriod) ||
        a.id.localeCompare(b.id),
    );
    const highCandidate: Candidate = {
      id: `monthly-record-${record!.period}`,
      center: record!.price,
      anchorPeriod: record!.period,
      anchorSession: record!.session,
      anchorClose: record!.close,
      side: "BELOW",
      confirmedSession: record!.knownFrom,
      confirmedAt: record!.knownAt,
      knownFrom: record!.knownFrom,
      knownAt: record!.knownAt,
      prominence: 0,
    };
    const high = makeZone(
      highCandidate,
      prefix,
      current,
      "HISTORY_HIGH",
      contactsFor(highCandidate),
    );
    const selected: MonthlyZone[] = [];
    const add = (zone: MonthlyZone) => {
      if (
        selected.length < C.maximumRepeatedZones &&
        selected.every(
          (chosen) =>
            Math.abs(Math.log(zone.center / chosen.center)) >
            C.minimumSeparation,
        ) &&
        Math.abs(Math.log(zone.center / high.center)) > C.minimumSeparation
      )
        selected.push(zone);
    };
    // Reserve room for recent major monthly turns, even before a third retest exists.
    const majorTurns = qualified
      .filter(
        (zone) =>
          zone.reversalProminence >= C.majorSwingProminence ||
          zone.dominance.radiusMonths >= C.minimumDominanceMonths,
      )
      .sort(
        (a, b) =>
          b.anchorPeriod.localeCompare(a.anchorPeriod) ||
          b.prominence - a.prominence,
      );
    for (const zone of majorTurns) {
      if (selected.length >= C.maximumMajorSwings) break;
      add(zone);
    }
    for (const zone of qualified) add(zone);
    // Historical landmarks are ranked independently of today's price. The view
    // clips them to its selected price range, so old extremes appear on long spans.
    let historicalCount = 0;
    for (const landmark of historical.sort(
      (a, b) =>
        b.dominance.radiusMonths - a.dominance.radiusMonths ||
        b.reversalProminence - a.reversalProminence ||
        a.id.localeCompare(b.id),
    )) {
      if (historicalCount >= C.maximumHistoricalZones) break;
      if (
        selected.some(
          (zone) =>
            Math.abs(Math.log(zone.center / landmark.center)) <=
            C.minimumSeparation,
        ) ||
        Math.abs(Math.log(high.center / landmark.center)) <= C.minimumSeparation
      )
        continue;
      selected.push(landmark);
      historicalCount++;
    }
    selected.push(high);
    snapshots.push({
      session: current.session,
      period: current.period,
      availableAt: current.availableAt,
      zones: selected.sort((a, b) => a.center - b.center),
    });
  }
  return snapshots;
}
