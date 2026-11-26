/** Retrospective reference regions ONLY. Signal engines never import this module. */
import type { Observation } from "./types";
export const TARGET_PROTOCOL = {
  version: "turn-regions-v1",
  reversals: [0.1, 0.15, 0.2],
  primary: 0.15,
  maxConfirmation: 126,
  sellBefore: 21,
  sellAfter: 5,
  buyBefore: 3,
  buyAfter: 21,
  sellDistance: 0.05,
  buyDistances: [0.08, 0.15],
  primaryBuyDistance: 0.08,
  orderMaturity: 147,
} as const;
export type TurnTarget = {
  id: string;
  direction: "Buy" | "Sell";
  date: string;
  plotDate: string;
  price: number;
  index: number;
  confirmedDate: string;
  confirmationIndex: number;
  scorable: boolean;
  regionStart: string;
  regionEnd: string;
  regionStartIndex: number;
  regionEndIndex: number;
};
export type TargetSet = {
  reversal: number;
  targets: TurnTarget[];
  pending: { date: string; price: number; direction: "Buy" | "Sell" } | null;
};
export function retrospectiveTargets(
  input: Observation[],
  asOf: string,
  reversal: number = TARGET_PROTOCOL.primary,
): TargetSet {
  const p = input.filter((p) => p.availableDate <= asOf);
  if (!p.length) return { reversal, targets: [], pending: null };
  let direction: "up" | "down" = "up",
    extreme = 0;
  const targets: TurnTarget[] = [];
  const add = (i: number, confirmed: number, side: "Buy" | "Sell") => {
    const before =
        side === "Sell"
          ? TARGET_PROTOCOL.sellBefore
          : TARGET_PROTOCOL.buyBefore,
      after =
        side === "Sell" ? TARGET_PROTOCOL.sellAfter : TARGET_PROTOCOL.buyAfter;
    const lo = Math.max(0, i - before),
      hi = Math.min(p.length - 1, i + after);
    targets.push({
      id: `${side}-${p[i].date}`,
      direction: side,
      date: p[i].date,
      plotDate: p[i].availableDate,
      price: p[i].value,
      index: i,
      confirmedDate: p[confirmed].availableDate,
      confirmationIndex: confirmed,
      scorable: confirmed - i <= TARGET_PROTOCOL.maxConfirmation,
      regionStart: p[lo].availableDate,
      regionEnd: p[hi].availableDate,
      regionStartIndex: lo,
      regionEndIndex: hi,
    });
  };
  for (let i = 1; i < p.length; i++) {
    if (direction === "up") {
      if (p[i].value >= p[extreme].value) extreme = i;
      else if (p[i].value / p[extreme].value - 1 <= -reversal + 1e-12) {
        add(extreme, i, "Sell");
        direction = "down";
        extreme = i;
      }
    } else {
      if (p[i].value <= p[extreme].value) extreme = i;
      else if (p[i].value / p[extreme].value - 1 >= reversal - 1e-12) {
        add(extreme, i, "Buy");
        direction = "up";
        extreme = i;
      }
    }
  }
  return {
    reversal,
    targets,
    pending: {
      date: p[extreme].date,
      price: p[extreme].value,
      direction: direction === "up" ? "Sell" : "Buy",
    },
  };
}
