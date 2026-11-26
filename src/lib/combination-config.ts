export const COMBINATION_RULES = {
  version: "turn-combinations-v1",
  exitAverages: [10, 50],
  persistence: [1, 3],
  goldAverage: 50,
  recoveryAverage: 5,
  recoverySlope: 2,
  momentumWindow: 20,
  creditStressPP: 0.25,
  realYieldRisePP: 0.2,
  bondLoss: -0.02,
  dollarGain: 0.01,
} as const;
const modes = ["gold", "stress", "crossasset", "ensemble"] as const;
export type CombinationMode = (typeof modes)[number];
const names = {
  gold: "Gold + trend",
  stress: "Credit/options + trend",
  crossasset: "Cross-asset blocks",
  ensemble: "Combined evidence blocks",
};
export const COMBINATIONS = modes.flatMap((mode) =>
  COMBINATION_RULES.exitAverages.flatMap((exit) =>
    COMBINATION_RULES.persistence.map((persistence) => ({
      id: `turn-${mode}-${exit}-${persistence}`,
      mode,
      exit,
      persistence,
      label: `${names[mode]} · SMA${exit} · ${persistence} session${persistence === 1 ? "" : "s"}`,
    })),
  ),
);
