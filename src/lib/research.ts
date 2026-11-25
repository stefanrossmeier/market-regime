import type {
  FeatureRow,
  Observation,
  ResearchSignal,
  ResearchEvent,
} from "./types";
import { mean } from "./features";
const BROCK =
  "https://onlinelibrary.wiley.com/doi/full/10.1111/j.1540-6261.1992.tb04681.x";
const FABER = "https://mebfaber.com/timing-model/";
const MOMENTUM =
  "https://www.aqr.com/Insights/Datasets/Time-Series-Momentum-Original-Paper-Data";
function side(value: number, threshold: number): "Buy" | "Sell" | null {
  return value > threshold ? "Buy" : value < threshold ? "Sell" : null;
}
/** Signal generation reads past/current observations only. Outcome evaluation is separate. */
export function establishedSignals(
  prices: Observation[],
  monthly: FeatureRow[],
  asOf: string,
  commonStart: string,
) {
  const events: ResearchEvent[] = [],
    signals: ResearchSignal[] = [];
  const available = prices.filter((x) => x.availableDate <= asOf);
  for (const length of [50, 200]) {
    const id = "sma" + length + "d",
      label = length + "-session price trend";
    let previous: "Buy" | "Sell" | null = null,
      lastValue: number | null = null,
      lastThreshold: number | null = null,
      lastDate: string | null = null;
    for (let i = length - 1; i < available.length; i++) {
      const current = available[i],
        sma = mean(available.slice(i - length + 1, i + 1).map((x) => x.value)),
        stance = side(current.value, sma);
      if (
        stance &&
        previous &&
        stance !== previous &&
        current.availableDate >= commonStart
      )
        events.push({
          date: current.availableDate,
          observationDate: current.date,
          rule: id,
          label,
          direction: stance,
          provisional: false,
        });
      if (stance) previous = stance;
      lastValue = current.value;
      lastThreshold = sma;
      lastDate = current.availableDate;
    }
    signals.push({
      id,
      label,
      cadence: "Completed daily closes",
      stance: previous,
      value: lastValue,
      threshold: lastThreshold,
      date: lastDate,
      description: `Price above/below the trailing ${length}-trading-session SMA. No calendar-day duplicates and no extra monthly confirmation.`,
      source: BROCK,
      adaptation:
        "Published moving-average rule family; SPX application, not the original DJIA study.",
    });
  }
  const completed = monthly.filter((r) => r.complete);
  for (const id of ["sma10m", "momentum12m"]) {
    const label =
      id === "sma10m" ? "10-month price trend" : "12-month excess momentum";
    let previous: "Buy" | "Sell" | null = null,
      lastValue: number | null = null,
      lastThreshold: number | null = null,
      lastDate: string | null = null;
    for (let i = 0; i < completed.length; i++) {
      const row = completed[i];
      let value: number | null = null,
        threshold: number | null = null;
      if (id === "sma10m") {
        value = row.values.sp500.value;
        threshold = row.features.sma_10m;
      } else if (i >= 12 && row.features.mom_12m != null) {
        const rates = completed
          .slice(i - 11, i + 1)
          .map((r) => r.values.fed_funds.value);
        if (rates.every((x) => x != null)) {
          value = row.features.mom_12m;
          threshold =
            rates.reduce<number>((p, r) => p * (1 + r! / 100) ** (1 / 12), 1) -
            1;
        }
      }
      if (value == null || threshold == null) {
        previous = null;
        continue;
      }
      const stance = side(value, threshold);
      if (stance && previous && stance !== previous)
        events.push({
          date: row.decisionDate,
          observationDate: row.date,
          rule: id,
          label,
          direction: stance,
          provisional: false,
        });
      if (stance) previous = stance;
      lastValue = value;
      lastThreshold = threshold;
      lastDate = row.decisionDate;
    }
    signals.push({
      id,
      label,
      cadence: "Latest completed month",
      stance: previous,
      value: lastValue,
      threshold: lastThreshold,
      date: lastDate,
      description:
        id === "sma10m"
          ? "Monthly price above/below its SMA10, acted on at the next decision date. No two-month delay."
          : "Trailing 12-month SPX return relative to trailing compounded DFF cash proxy.",
      source: id === "sma10m" ? FABER : MOMENTUM,
      adaptation:
        id === "sma10m"
          ? "Price-index trend; does not replicate the published multi-asset portfolio."
          : "Research-inspired SPX/cash adaptation, not a replication of diversified futures TSMOM.",
    });
  }
  return {
    signals,
    events: events.sort(
      (a, b) => a.date.localeCompare(b.date) || a.rule.localeCompare(b.rule),
    ),
  };
}
