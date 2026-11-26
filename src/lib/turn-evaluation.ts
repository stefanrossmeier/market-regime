/** Retrospective scoring only: actual orders versus independently labelled regions. */
import { featureContrasts, type FeatureContrast } from "./turn-contrasts";
import type { Observation, ResearchEvent } from "./types";
import type { Portfolio } from "./backtesting";
import { simulatePortfolio } from "./backtesting";
import type { BacktestCosts } from "./backtest-config";
import {
  retrospectiveTargets,
  TARGET_PROTOCOL,
  type TurnTarget,
} from "./turn-targets";
import type { CombinationSignals } from "./combinations";
export const TURN_PERIODS = [
  {
    id: "all",
    label: "All shared history",
    start: "1997-01-01",
    end: "9999-12-31",
  },
  {
    id: "development",
    label: "Before 2015",
    start: "1997-01-01",
    end: "2015-01-01",
  },
  {
    id: "2015-2019",
    label: "2015–2019",
    start: "2015-01-01",
    end: "2020-01-01",
  },
  {
    id: "2020-2023",
    label: "2020–2023",
    start: "2020-01-01",
    end: "2024-01-01",
  },
  {
    id: "2024-now",
    label: "2024 onward",
    start: "2024-01-01",
    end: "9999-12-31",
  },
] as const;
export type OrderMatch = {
  detectionDate?: string | null;
  observationDate?: string | null;
  cost?: number;
  benchmarkPrice?: number;
  rule: string;
  direction: "Buy" | "Sell";
  date: string;
  index: number;
  pending: boolean;
  targetId: string | null;
  targetDate: string | null;
  offset: number | null;
  priceDistance: number | null;
  moveCoverage: number | null;
};
export type RegionScore = {
  rule: string;
  label: string;
  period: string;
  direction: "Buy" | "Sell";
  orders: number;
  hits: number;
  precision: number | null;
  targets: number;
  caught: number;
  recall: number | null;
  falseAlarms: number;
  misses: number;
  pending: number;
  meanOffset: number | null;
  meanPriceDistance: number | null;
  meanMoveCoverage: number | null;
};
export type RegionAssessment = {
  contrasts?: FeatureContrast[];
  reversal: number;
  buyDistance: number;
  scores: RegionScore[];
  orders: OrderMatch[];
};
export type TurnResearch = {
  protocol: typeof TARGET_PROTOCOL;
  periods: typeof TURN_PERIODS;
  coverageStart: string | null;
  coverageEnd: string | null;
  matureOrderThrough: string | null;
  matureTargetThrough: string | null;
  targets: ReturnType<typeof retrospectiveTargets>[];
  assessments: RegionAssessment[];
  portfolios: Omit<Portfolio, "curve" | "trades">[];
  candidateFeatures: {
    rules: CombinationSignals["rules"];
    firstAvailable: string | null;
    latest: CombinationSignals["rows"][number] | null;
  };
};
const avg = (a: number[]) =>
  a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
/** Chronological maximum-cardinality, minimum-distance matching; no duplicate target wins. */
export function matchRegions(
  orders: OrderMatch[],
  targets: TurnTarget[],
  prices: Observation[],
  buyDistance: number,
) {
  const result = new Map<number, TurnTarget>();
  for (const side of ["Buy", "Sell"] as const) {
    const os = orders
        .map((o, i) => ({ o, i }))
        .filter((x) => !x.o.pending && x.o.direction === side),
      ts = targets.filter((t) => t.scorable && t.direction === side),
      n = os.length,
      m = ts.length;
    const hits = Array.from({ length: n + 1 }, () => new Int32Array(m + 1)),
      cost = Array.from({ length: n + 1 }, () => new Float64Array(m + 1)),
      action = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
    for (let i = 1; i <= n; i++)
      for (let j = 1; j <= m; j++) {
        let h = hits[i - 1][j],
          c = cost[i - 1][j],
          a = 1;
        const better = (nh: number, nc: number) =>
          nh > h || (nh === h && nc < c);
        if (better(hits[i][j - 1], cost[i][j - 1])) {
          h = hits[i][j - 1];
          c = cost[i][j - 1];
          a = 2;
        }
        const o = os[i - 1].o,
          t = ts[j - 1],
          distance = prices[o.index].value / t.price - 1;
        const near =
          o.index >= t.regionStartIndex &&
          o.index <= t.regionEndIndex &&
          Math.abs(distance) <=
            (side === "Sell" ? TARGET_PROTOCOL.sellDistance : buyDistance) +
              1e-12;
        const nh = hits[i - 1][j - 1] + 1,
          nc =
            cost[i - 1][j - 1] +
            Math.abs(o.index - t.index) +
            Math.abs(distance) * 100;
        if (near && better(nh, nc)) {
          h = nh;
          c = nc;
          a = 3;
        }
        hits[i][j] = h;
        cost[i][j] = c;
        action[i][j] = a;
      }
    let i = n,
      j = m;
    while (i && j) {
      if (action[i][j] === 3) {
        result.set(os[i - 1].i, ts[j - 1]);
        i--;
        j--;
      } else if (action[i][j] === 2) j--;
      else i--;
    }
  }
  return result;
}
export function assessRegions(
  portfolios: Portfolio[],
  events: ResearchEvent[],
  prices: Observation[],
  targets: TurnTarget[],
  buyDistance: number,
  coverageStart: string,
): RegionAssessment {
  const maturity = prices.length - 1 - TARGET_PROTOCOL.orderMaturity,
    targetMaturity = maturity - TARGET_PROTOCOL.buyAfter;
  const scores: RegionScore[] = [],
    allOrders: OrderMatch[] = [];
  for (const portfolio of portfolios.filter((p) => p.rule !== "buy-hold")) {
    const actual = portfolio.trades.filter((t) => {
      if (t.date !== portfolio.start) return true;
      return events.some(
        (e) =>
          e.rule === portfolio.rule &&
          !e.initial &&
          e.direction === t.direction &&
          e.date >= portfolio.start &&
          e.date <= t.date,
      );
    });
    const orders: OrderMatch[] = actual.flatMap((t) => {
      const detection = events
        .filter(
          (e) =>
            e.rule === portfolio.rule &&
            e.direction === t.direction &&
            e.date <= t.date &&
            !e.initial,
        )
        .sort((a, b) => a.date.localeCompare(b.date))
        .at(-1);
      const index = prices.findIndex((p) => p.date === t.date);
      return index < 0
        ? []
        : [
            {
              detectionDate: detection?.date ?? null,
              observationDate: detection?.observationDate ?? null,
              cost: t.cost,
              benchmarkPrice: t.price,
              rule: portfolio.rule,
              direction: t.direction,
              date: t.date,
              index,
              pending: index > maturity,
              targetId: null,
              targetDate: null,
              offset: null,
              priceDistance: null,
              moveCoverage: null,
            },
          ];
    });
    const eligible = targets.filter(
        (t) => t.date >= coverageStart && t.scorable,
      ),
      matches = matchRegions(orders, eligible, prices, buyDistance);
    const position = new Uint8Array(prices.length);
    let cursor = 0,
      invested = false;
    for (let i = 0; i < prices.length; i++) {
      while (
        cursor < portfolio.trades.length &&
        portfolio.trades[cursor].date <= prices[i].date
      ) {
        invested = portfolio.trades[cursor].direction === "Buy";
        cursor++;
      }
      position[i] = Number(invested);
    }
    const moveCoverage = (target: TurnTarget) => {
      const next = targets.find(
        (t) => t.index > target.index && t.direction !== target.direction,
      );
      if (!next) return null;
      const path = position.slice(target.index, next.index + 1);
      return path.length
        ? Array.from(path).filter((v) =>
            target.direction === "Buy" ? v === 1 : v === 0,
          ).length / path.length
        : null;
    };
    for (const [i, t] of matches) {
      orders[i].targetId = t.id;
      orders[i].targetDate = t.date;
      orders[i].offset = orders[i].index - t.index;
      orders[i].priceDistance = prices[orders[i].index].value / t.price - 1;
      orders[i].moveCoverage = moveCoverage(t);
    }
    allOrders.push(...orders);
    for (const period of TURN_PERIODS)
      for (const direction of ["Buy", "Sell"] as const) {
        const os = orders.filter(
            (o) =>
              o.direction === direction &&
              o.date >= period.start &&
              o.date < period.end,
          ),
          mature = os.filter((o) => !o.pending),
          hit = mature.filter((o) => o.targetId !== null);
        const ts = eligible.filter(
            (t) =>
              t.direction === direction &&
              t.index <= targetMaturity &&
              t.date >= period.start &&
              t.date < period.end,
          ),
          caught = ts.filter((t) => orders.some((o) => o.targetId === t.id));
        scores.push({
          rule: portfolio.rule,
          label: portfolio.label,
          period: period.id,
          direction,
          orders: mature.length,
          hits: hit.length,
          precision: mature.length ? hit.length / mature.length : null,
          targets: ts.length,
          caught: caught.length,
          recall: ts.length ? caught.length / ts.length : null,
          falseAlarms: mature.length - hit.length,
          misses: ts.length - caught.length,
          pending: os.length - mature.length,
          meanOffset: avg(hit.map((o) => o.offset!)),
          meanPriceDistance: avg(hit.map((o) => o.priceDistance!)),
          meanMoveCoverage: avg(
            ts.map(moveCoverage).filter((x): x is number => x !== null),
          ),
        });
      }
  }
  return { reversal: 0, buyDistance, scores, orders: allOrders };
}
export function buildTurnResearch(
  signals: CombinationSignals,
  events: ResearchEvent[],
  series: Record<string, Observation[]>,
  asOf: string,
  costs: BacktestCosts,
  definitions: { id: string; label: string }[],
  baselineStart: string | null,
): TurnResearch {
  const prices = (series.sp500 || []).filter((p) => p.availableDate <= asOf),
    start =
      signals.firstAvailable && baselineStart
        ? signals.firstAvailable > baselineStart
          ? signals.firstAvailable
          : baselineStart
        : null;
  const targets = TARGET_PROTOCOL.reversals.map((r) =>
    retrospectiveTargets(prices, asOf, r),
  );
  const portfolios: Portfolio[] = [];
  if (start)
    for (const d of [
      ...definitions,
      { id: "buy-hold", label: "Buy and hold SPY" },
    ]) {
      const p = simulatePortfolio(
        d.id,
        d.label,
        events,
        series,
        asOf,
        start,
        "9999-12-31",
        "later",
        costs,
      );
      if (p) portfolios.push(p);
    }
  const assessments = start
    ? targets.flatMap((set) =>
        TARGET_PROTOCOL.buyDistances.map((buyDistance) => ({
          ...assessRegions(
            portfolios,
            events,
            prices,
            set.targets,
            buyDistance,
            start,
          ),
          reversal: set.reversal,
          contrasts: featureContrasts(
            signals.rows,
            prices,
            set.targets,
            buyDistance,
            start,
            TURN_PERIODS,
          ),
        })),
      )
    : [];
  const orderCut = prices.length - 1 - TARGET_PROTOCOL.orderMaturity,
    targetCut = orderCut - TARGET_PROTOCOL.buyAfter;
  return {
    protocol: TARGET_PROTOCOL,
    periods: TURN_PERIODS,
    coverageStart: start,
    coverageEnd: portfolios.at(-1)?.end ?? null,
    matureOrderThrough: prices[orderCut]?.date ?? null,
    matureTargetThrough: prices[targetCut]?.date ?? null,
    targets,
    assessments,
    portfolios: portfolios.map(({ curve, trades, ...summary }) => summary),
    candidateFeatures: {
      rules: signals.rules,
      firstAvailable: signals.firstAvailable,
      latest: signals.rows.at(-1) ?? null,
    },
  };
}
