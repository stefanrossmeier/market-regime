import { REGIMES, type RegimeRow } from "./regime-types";
import { sampleStd } from "./regime";
const summary = (xs: number[]) => {
  if (!xs.length)
    return {
      n: 0,
      mean: null,
      median: null,
      standardDeviation: null,
      negativeFrequency: null,
    };
  const sorted = [...xs].sort((a, b) => a - b),
    mid = Math.floor(xs.length / 2);
  return {
    n: xs.length,
    mean: xs.reduce((a, b) => a + b, 0) / xs.length,
    median: xs.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2,
    standardDeviation: xs.length > 1 ? sampleStd(xs) : 0,
    negativeFrequency: xs.filter((x) => x < 0).length / xs.length,
  };
};
export function evaluateRegimes(rows: RegimeRow[], annualization = 252) {
  const valid = rows.filter((x) => x.result),
    counts = REGIMES.map((r) => {
      const selected = valid.filter((x) => x.result!.regime === r.key),
        episodes: number[] = [];
      for (let i = 0; i < rows.length; i++)
        if (
          rows[i].result?.regime === r.key &&
          (i === rows.length - 1 || rows[i + 1].result?.regime !== r.key)
        )
          episodes.push(rows[i].result!.regimeDurationSessions);
      const transitions = REGIMES.map((to) => ({
        to: to.key,
        count: rows.reduce(
          (n, x, i) =>
            n +
            (x.result?.regime === r.key &&
            rows[i + 1]?.result?.previousSessionRegime === r.key &&
            rows[i + 1]?.result?.regime === to.key
              ? 1
              : 0),
          0,
        ),
      }));
      const observations = transitions.reduce((n, x) => n + x.count, 0);
      const forward = [5, 21, 63].map((horizon) => {
        const returns: number[] = [],
          volatility: number[] = [],
          drawdowns: number[] = [];
        rows.forEach((row, i) => {
          if (row.result?.regime !== r.key || i + horizon >= rows.length)
            return;
          const future = rows.slice(i, i + horizon + 1);
          if (future.some((x) => x.sp500 === null || x.vix === null)) return;
          const prices = future.map((x) => x.sp500!),
            logs = prices.slice(1).map((p, j) => Math.log(p / prices[j]));
          returns.push(prices.at(-1)! / prices[0] - 1);
          volatility.push(sampleStd(logs) * Math.sqrt(annualization) * 100);
          let peak = prices[0],
            dd = 0;
          for (const p of prices) {
            peak = Math.max(peak, p);
            dd = Math.min(dd, p / peak - 1);
          }
          drawdowns.push(dd);
        });
        return {
          horizonSessions: horizon,
          returns: summary(returns),
          realizedVolatilityPct: summary(volatility),
          maximumDrawdown: summary(drawdowns),
        };
      });
      return {
        regime: r.key,
        sessions: selected.length,
        fraction: valid.length ? selected.length / valid.length : null,
        episodes: episodes.length,
        episodeDurationSessions: summary(episodes),
        shortEpisodesAtMost5: episodes.length
          ? episodes.filter((x) => x <= 5).length / episodes.length
          : null,
        transitionObservations: observations,
        transitions: transitions.map((t) => ({
          ...t,
          probability: observations ? t.count / observations : null,
        })),
        forward,
      };
    });
  const changesPerYear: Record<string, number> = {};
  for (const row of valid) {
    const y = row.date.slice(0, 4);
    changesPerYear[y] =
      (changesPerYear[y] || 0) + (row.result!.regimeChanged ? 1 : 0);
  }
  return {
    validSessions: valid.length,
    firstSession: valid[0]?.date || null,
    lastSession: valid.at(-1)?.date || null,
    changesPerYear,
    regimes: counts,
    notes: [
      "Forward windows overlap and observations are serially correlated; no independent-sample confidence or classification accuracy is claimed.",
      "Returns are S&P 500 price returns; drawdown is maximum peak-to-trough closing drawdown within each fixed forward horizon, including the starting close.",
      "Incomplete forward horizons and windows with missing inputs are excluded. Boundary and gap-truncated episodes are included and may be censored.",
    ],
  };
}
