export const DEFAULT_CONFIG = {
  modelVersion: "1.0.0",
  annualizationSessions: 252,
  trend: {
    lookbacks: [21, 63, 126],
    weights: [0.2, 0.5, 0.3],
    epsilon: 1e-12,
    initialThreshold: 25,
    strongThreshold: 60,
    entryThreshold: 30,
    exitThreshold: 20,
  },
  volatility: {
    realizedLookback: 21,
    percentileLookback: 756,
    realizedWeight: 0.4,
    impliedWeight: 0.6,
    lowBoundary: 25,
    highBoundary: 70,
    extremeBoundary: 90,
    entryThreshold: 75,
    exitThreshold: 65,
  },
  emaSpan: 5,
  hysteresis: true,
};
export type RegimeConfig = typeof DEFAULT_CONFIG;
export function validateConfig(c: RegimeConfig) {
  const fail = () => {
    throw new Error("Invalid regime configuration");
  };
  if (!c || !c.trend || !c.volatility) fail();
  const t = c.trend,
    v = c.volatility;
  const integer = (x: number, min = 1) => Number.isSafeInteger(x) && x >= min;
  const finite = (x: number) => Number.isFinite(x);
  const weights = (xs: number[]) =>
    xs.every((x) => finite(x) && x >= 0) &&
    Math.abs(xs.reduce((a, b) => a + b, 0) - 1) < 1e-12;
  if (
    typeof c.modelVersion !== "string" ||
    !c.modelVersion ||
    !integer(c.annualizationSessions) ||
    !integer(c.emaSpan) ||
    typeof c.hysteresis !== "boolean"
  )
    fail();
  if (
    !Array.isArray(t.lookbacks) ||
    !Array.isArray(t.weights) ||
    !t.lookbacks.length ||
    t.lookbacks.length !== t.weights.length ||
    new Set(t.lookbacks).size !== t.lookbacks.length ||
    !t.lookbacks.every((x) => integer(x, 2)) ||
    !weights(t.weights) ||
    !finite(t.epsilon) ||
    t.epsilon <= 0
  )
    fail();
  if (
    ![
      t.exitThreshold,
      t.initialThreshold,
      t.entryThreshold,
      t.strongThreshold,
    ].every(finite) ||
    !(
      0 <= t.exitThreshold &&
      t.exitThreshold < t.initialThreshold &&
      t.initialThreshold < t.entryThreshold &&
      t.entryThreshold <= t.strongThreshold &&
      t.strongThreshold <= 100
    )
  )
    fail();
  if (
    !integer(v.realizedLookback, 2) ||
    !integer(v.percentileLookback) ||
    !weights([v.realizedWeight, v.impliedWeight])
  )
    fail();
  if (
    ![
      v.lowBoundary,
      v.highBoundary,
      v.extremeBoundary,
      v.exitThreshold,
      v.entryThreshold,
    ].every(finite) ||
    !(
      0 <= v.lowBoundary &&
      v.lowBoundary < v.highBoundary &&
      v.highBoundary < v.extremeBoundary &&
      v.extremeBoundary <= 100 &&
      0 <= v.exitThreshold &&
      v.exitThreshold < v.highBoundary &&
      v.highBoundary < v.entryThreshold &&
      v.entryThreshold <= 100
    )
  )
    fail();
  return c;
}
export const requiredPrices = (c: RegimeConfig) =>
  Math.max(
    Math.max(...c.trend.lookbacks) + 1,
    c.volatility.realizedLookback + c.volatility.percentileLookback + 1,
  );
