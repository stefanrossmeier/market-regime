import type { Recipe } from "./rule-editor";
/** Deep-discount entry; exit on a fresh downward crossing, retain stance otherwise. */
export const deepDipRecipe = (): Recipe => ({
  version: 2,
  id: "deep-dip-sma200",
  name: "Deep dip · 25% below SMA200",
  features: [],
  confirmation: 1,
  otherwise: "hold",
  conflict: "Buy",
  buy: {
    kind: "group",
    mode: "all",
    children: [
      {
        kind: "condition",
        left: "price",
        operator: "<=",
        right: { feature: "daily.sma200", offsetPercent: -25 },
      },
    ],
  },
  sell: {
    kind: "group",
    mode: "all",
    children: [
      {
        kind: "condition",
        left: "price",
        operator: "crossBelow",
        right: { feature: "daily.sma200" },
      },
    ],
  },
});
