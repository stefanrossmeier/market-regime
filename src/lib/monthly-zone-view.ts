import {
  MONTHLY_ZONE_CONFIG,
  type ZoneSnapshot,
  type ZoneSpan,
} from "./monthly-zone-types";
export function zonesAt(snapshots: ZoneSnapshot[], session: string) {
  return snapshots.findLast((snapshot) => snapshot.session <= session) || null;
}
// Current-map geometry is continuous. Dashed pre-confirmation history is evidence,
// never a claim that the zone was known at the earlier contact.
export function monthlyZoneSpans(
  snapshots: ZoneSnapshot[],
  dates: string[],
  includeRetired = false,
): ZoneSpan[] {
  if (!dates.length) return [];
  const end = dates.at(-1)!,
    current = zonesAt(snapshots, end),
    active = new Set(current?.zones.map((zone) => zone.id) || []),
    selected = new Map<
      string,
      { zone: ZoneSnapshot["zones"][number]; lastSelected: string }
    >();
  if (includeRetired) {
    for (const snapshot of snapshots) {
      if (snapshot.session > end) break;
      for (const zone of snapshot.zones)
        selected.set(zone.id, { zone, lastSelected: snapshot.session });
    }
  } else
    for (const zone of current?.zones || [])
      selected.set(zone.id, { zone, lastSelected: end });
  const indexAt = (date: string) => {
    const index = dates.findIndex((d) => d >= date);
    return index < 0 ? dates.length : index;
  };
  return [...selected.values()]
    .map(({ zone, lastSelected }) => {
      const firstContact = zone.contacts[0]?.session || zone.anchorSession;
      const x1 = Math.max(
          0,
          indexAt(firstContact) - MONTHLY_ZONE_CONFIG.evidenceLeadSessions,
        ),
        label = active.has(zone.id),
        x2 = label
          ? dates.length - 0.5
          : Math.min(dates.length - 0.5, indexAt(lastSelected) + 0.5);
      return {
        zone,
        x1,
        x2,
        knownX: Math.max(x1, Math.min(x2, indexAt(zone.knownFrom))),
        label,
      };
    })
    .filter((span) => span.x1 < span.x2);
}
