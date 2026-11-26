/** Completed daily quotes only; no evaluation imports or future extrema. */
import type { Observation, ResearchEvent } from "./types";
import { ALTERNATIVE_RULES, STRATEGIES } from "./strategies";
export function priceStrategies(
  input: Observation[],
  asOf: string,
  commonStart: string,
): ResearchEvent[] {
  const prices = input.filter((p) => p.availableDate <= asOf),
    events: ResearchEvent[] = [];
  const seeded = new Set<string>();
  const emit = (
    i: number,
    rule: string,
    direction: "Buy" | "Sell",
    initial = false,
  ) => {
    const p = prices[i];
    if (p.availableDate >= commonStart) {
      seeded.add(rule);
      events.push({
        rule,
        label: STRATEGIES.find((s) => s.id === rule)!.label,
        date: p.availableDate,
        observationDate: p.date,
        direction,
        provisional: false,
        ...(initial ? { initial: true } : {}),
      });
    }
  };
  let cross: "Buy" | "Sell" | null = null,
    buffer: "Buy" | "Sell" | null = null;
  const channelState: Record<string, "Buy" | "Sell"> = {
    breakout20: "Sell",
    breakout55: "Sell",
  };
  for (let i = 0; i < prices.length; i++) {
    const p = prices[i],
      mean = (n: number) =>
        i < n - 1
          ? null
          : prices.slice(i - n + 1, i + 1).reduce((s, p) => s + p.value, 0) / n;
    const sma50 = mean(50),
      sma200 = mean(200);
    if (sma50 != null && sma200 != null) {
      const side = sma50 > sma200 ? "Buy" : sma50 < sma200 ? "Sell" : null;
      if (side && cross && side !== cross) emit(i, "ma50-200", side);
      // Record initial stance for fair period initialization, without counting a false cross.
      if (side && !cross) emit(i, "ma50-200", side, true);
      if (side) cross = side;
      const next: "Buy" | "Sell" | null =
        p.value > sma200 * (1 + ALTERNATIVE_RULES.buffer)
          ? "Buy"
          : p.value < sma200 * (1 - ALTERNATIVE_RULES.buffer)
            ? "Sell"
            : buffer;
      if (next && next !== buffer) emit(i, "buffer200", next, buffer === null);
      if (next) buffer = next;
      if (!buffer) {
        buffer = p.value >= sma200 ? "Buy" : "Sell";
        emit(i, "buffer200", buffer, true);
      }
    }
    for (const [id, entry, exit] of [
      ["breakout20", 20, 10],
      ["breakout55", 55, 20],
    ] as const) {
      if (i < entry) continue;
      // An initial cash stance is retained separately from genuine breakout events.
      if (i === entry) emit(i, id, "Sell", true);
      const high = Math.max(...prices.slice(i - entry, i).map((p) => p.value)),
        low = Math.min(...prices.slice(i - exit, i).map((p) => p.value));
      const next =
        p.value > high ? "Buy" : p.value < low ? "Sell" : channelState[id];
      if (next !== channelState[id]) {
        emit(i, id, next);
        channelState[id] = next;
      }
    }
    // Preserve the already-known stance when the output window starts after warmup.
    for (const [id, state, ready] of [
      ["ma50-200", cross, i >= 199],
      ["buffer200", buffer, i >= 199],
      ["breakout20", channelState.breakout20, i >= 20],
      ["breakout55", channelState.breakout55, i >= 55],
    ] as const)
      if (ready && state && !seeded.has(id)) emit(i, id, state, true);
  }
  return events.sort(
    (a, b) => a.date.localeCompare(b.date) || a.rule.localeCompare(b.rule),
  );
}
