import type { FeatureRow, SignalEvent } from "./types";
import { RULES } from "./config";
/** Emitted on detection date. No peak or trough is labeled retrospectively. */
export function detectEvents(rows: FeatureRow[]): SignalEvent[] {
  const events: SignalEvent[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i],
      previous = rows[i - 1];
    if (row.score == null || previous.score == null) continue;
    let kind: SignalEvent["kind"] | null = null,
      label = "";
    const improving = row.score > previous.score;
    if (!improving) {
      if (
        previous.score > RULES.sellThreshold &&
        row.score <= RULES.sellThreshold
      ) {
        kind = "defensive";
        label = "Defensive threshold crossed";
      } else if (
        previous.score >= RULES.buyThreshold &&
        row.score < RULES.buyThreshold
      ) {
        kind = "buy-lost";
        label = "Buy evidence lost";
      }
    } else {
      if (
        previous.score < RULES.buyThreshold &&
        row.score >= RULES.buyThreshold
      ) {
        kind = "buy-regained";
        label = "Buy evidence regained";
      } else if (
        previous.score <= RULES.sellThreshold &&
        row.score > RULES.sellThreshold
      ) {
        kind = "defensive-easing";
        label = "Defensive evidence easing";
      }
    }
    if (!kind && row.score !== previous.score) {
      const past = rows.slice(Math.max(0, i - 3), i).map((r) => r.score),
        before = rows.slice(Math.max(0, i - 4), i - 1).map((r) => r.score);
      if (past.every((x) => x != null) && before.every((x) => x != null)) {
        const distance = improving
          ? row.score - Math.min(...(past as number[]))
          : Math.max(...(past as number[])) - row.score;
        const priorDistance = before.length
          ? improving
            ? previous.score - Math.min(...(before as number[]))
            : Math.max(...(before as number[])) - previous.score
          : 0;
        if (distance >= 28.5 && priorDistance < 28.5) {
          kind = improving ? "improvement" : "deterioration";
          label = improving
            ? "Sharp evidence improvement"
            : "Sharp evidence deterioration";
        }
      }
    }
    if (kind)
      events.push({
        date: row.decisionDate,
        period: row.period,
        kind,
        direction: improving ? "improving" : "deteriorating",
        label,
        score: row.score,
        priorScore: previous.score,
        provisional: !row.complete,
      });
  }
  return events;
}
