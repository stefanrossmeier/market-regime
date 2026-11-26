import { COMBINATIONS } from "./combination-config";
/** Fixed comparison catalogue. Descriptions are shared by the selector and guide. */
export const STRATEGY_VERSION = "strategy-alternatives-v1";
const STANDARD_STRATEGIES = [
  {
    id: "ma50-200",
    label: "MA crossover · daily 50 / 200",
    group: "Price-based strategies",
    summary:
      "Buy when the daily SMA50 crosses above SMA200; Sell when it crosses below. Hold the previous position between crosses.",
    rules:
      "Use the arithmetic means of the latest 50 and 200 completed SPX trading closes. An equality preserves the previous side. Emit only an actual side change after both averages are available. No three-of-five filter or monthly confirmation.",
    risk: "This is a slow trend strategy. A death cross can arrive after substantial losses, and repeated crosses in sideways markets can cause costly exits.",
    overlays: ["sma50", "sma200"],
    source:
      "https://onlinelibrary.wiley.com/doi/full/10.1111/j.1540-6261.1992.tb04681.x",
  },
  {
    id: "buffer200",
    label: "Buffered trend · daily SMA200 ±1%",
    group: "Price-based strategies",
    summary:
      "Buy above 101% of SMA200; Sell below 99%. Keep the position inside the band.",
    rules:
      "Daily completed SPX closes, trailing SMA200 including the current completed quote, fixed ±1% band and no additional persistence. Initial direction is the side of SMA200 if outside the band has not yet occurred; this initialization is not counted as a crossover event.",
    risk: "The illustrative 1% buffer may reduce small whipsaws but adds delay. It is a custom fixed comparison, not a published optimal threshold.",
    overlays: ["bufferUpper", "bufferLower"],
    source: "https://mebfaber.com/timing-model/",
  },
  {
    id: "breakout20",
    label: "Fast breakout · daily 20 / 10",
    group: "Price-based strategies",
    summary:
      "Buy a close above the previous 20-session closing high; Sell below the previous 10-session closing low.",
    rules:
      "Exclude the current quote from both channel windows. Start with the first observed breakout; initial position is cash until an entry. Long or cash only. No shorting, Turtle trade-skipping rule, pyramiding, ATR sizing or stop system.",
    risk: "A fast channel can react sooner but false breakouts and turnover can be high. This close-only adaptation does not replicate an intraday Donchian or Turtle system.",
    overlays: ["channel20_high", "channel10_low"],
    source:
      "https://www.cmegroup.com/content/dam/cmegroup/education/files/jpm-momentum-strategies-2015-04-15.pdf",
  },
  {
    id: "breakout55",
    label: "Slower breakout · daily 55 / 20",
    group: "Price-based strategies",
    summary:
      "Buy a close above the previous 55-session closing high; Sell below the previous 20-session closing low.",
    rules:
      "Use the preceding 55/20 completed SPX closes, excluding the current quote. Initial position is cash until the first entry. Otherwise use the same close-only, long/cash conventions as the fast breakout.",
    risk: "A longer entry channel can miss early recoveries. The shorter exit window can still whipsaw, and the strategy can remain in cash during gains.",
    overlays: ["channel55_high", "channel20_low"],
    source:
      "https://www.cmegroup.com/content/dam/cmegroup/education/files/jpm-momentum-strategies-2015-04-15.pdf",
  },
  {
    id: "sma50d",
    label: "Price vs daily SMA50",
    group: "Price-based strategies",
    summary:
      "Buy when SPX crosses above its daily SMA50; Sell when it crosses below.",
    rules:
      "Trailing 50 actual daily closes. This compares price with one average; it is not the 50/200 average crossover.",
    risk: "More responsive than a 200-session price rule, with more whipsaws and trading costs.",
    overlays: ["sma50"],
    source:
      "https://onlinelibrary.wiley.com/doi/full/10.1111/j.1540-6261.1992.tb04681.x",
  },
  {
    id: "sma200d",
    label: "Price vs daily SMA200",
    group: "Price-based strategies",
    summary:
      "Buy when SPX crosses above its daily SMA200; Sell when it crosses below.",
    rules:
      "Trailing 200 actual daily closes. Price crossing this average is distinct from SMA50 crossing SMA200.",
    risk: "Slow exits and repeated small crossings can both occur.",
    overlays: ["sma200"],
    source:
      "https://onlinelibrary.wiley.com/doi/full/10.1111/j.1540-6261.1992.tb04681.x",
  },
  {
    id: "sma10m",
    label: "Monthly price vs SMA10",
    group: "Price-based strategies",
    summary:
      "Use each completed monthly SPX reading versus its trailing ten-month average.",
    rules:
      "Evaluated on the next monthly decision date. No extra two-month confirmation. This is the monthly comparison; selecting it does not turn it into a daily rule.",
    risk: "Lower decision frequency can miss fast declines and recoveries.",
    overlays: [],
    source: "https://mebfaber.com/timing-model/",
  },
  {
    id: "momentum12m",
    label: "Monthly 12-month excess momentum",
    group: "Price-based strategies",
    summary:
      "Compare trailing twelve-month SPX return with the trailing cash-return proxy.",
    rules:
      "Completed monthly observations and compounded DFF cash rates already available at each decision. SPX/cash adaptation of time-series momentum research.",
    risk: "Long momentum windows react slowly; results do not replicate a diversified futures portfolio.",
    overlays: [],
    source:
      "https://www.aqr.com/Insights/Datasets/Time-Series-Momentum-Original-Paper-Data",
  },
  {
    id: "daily-early",
    label: "Cross-market · SMA20 + one family",
    group: "Cross-market strategies",
    summary:
      "Combine a rising/falling SMA20 price condition with one recovery/stress family.",
    rules:
      "Families are equity participation/leadership, credit changes and matched-date options stress. Complete conditions must hold on three of five sessions. Rising/falling means change over five sessions. Buy above rising SMA20 with ≥1 recovery family; Sell below falling SMA20 with ≥1 stress family.",
    risk: "More evidence does not imply greater certainty. Related families and lagging input publications can still produce late or false exits.",
    overlays: ["sma20"],
    source: "/backtesting",
  },
  {
    id: "daily-confirmed",
    label: "Cross-market · SMA50 + two families",
    group: "Cross-market strategies",
    summary:
      "Require two stress families below falling SMA50; recover above rising SMA20 with two recovery families.",
    rules:
      "Three-of-five persistence applies to the full condition. The same family definitions are used as in the early combination. Each equity family gets one vote.",
    risk: "More confirmation can delay exits and miss the economic benefit of acting earlier.",
    overlays: ["sma20", "sma50"],
    source: "/backtesting",
  },
  {
    id: "daily-curve",
    label: "Cross-market · SMA50 + 10Y−3M context",
    group: "Cross-market strategies",
    summary:
      "Relax the two-family Sell requirement to one after a recent 10Y−3M inversion.",
    rules:
      "Below falling SMA50, use two stress families, or one if the yield spread inverted within the trailing 252 sessions. Recovery and persistence follow the confirmed combination. The Treasury measure is a difference in percentage points.",
    risk: "Inversion is economic context, not a precise exit clock. This variant did not improve the first later-period comparison.",
    overlays: ["sma20", "sma50"],
    source: "https://www.newyorkfed.org/research/capital_markets/ycfaq",
  },
  {
    id: "buy-hold",
    label: "Buy and hold SPY · benchmark",
    group: "Reference comparisons",
    summary:
      "Stay invested in SPY, with the same initial capital and entry-cost convention.",
    rules:
      "No exit or recovery signals. Adjusted SPY closes provide the dividend-adjusted return proxy. Do not force a terminal sale.",
    risk: "Full exposure includes the market's full drawdowns. It is the essential comparison for the opportunity cost of timing.",
    overlays: [],
    source: "/backtesting",
  },
] as const;
export const ALTERNATIVE_IDS = [
  "ma50-200",
  "buffer200",
  "breakout20",
  "breakout55",
] as const;
export const ALTERNATIVE_RULES = {
  version: STRATEGY_VERSION,
  buffer: 0.01,
  fastEntry: 20,
  fastExit: 10,
  slowEntry: 55,
  slowExit: 20,
} as const;

export const STRATEGIES = [
  ...STANDARD_STRATEGIES,
  ...COMBINATIONS.map((r) => ({
    id: r.id,
    label: r.label,
    group: "Turning-point experiments",
    summary: `Declining SMA${r.exit} with ${r.mode} evidence; recovery above rising SMA5. Require ${r.persistence} consecutive qualifying session${r.persistence === 1 ? "" : "s"}.`,
    rules: `Sell: price below SMA${r.exit} and that average below its value five sessions earlier, plus ${r.mode === "gold" ? "gold above its own SMA50 and gold/SPY relative return over 20 sessions positive" : r.mode === "stress" ? "HY OAS widening at least 0.25 percentage points over 20 sessions or matched VIX/VIX3M above 1" : r.mode === "crossasset" ? "gold strength with credit/options stress, or positive IEF 20-session return with VIX/VIX3M above 1, or TLT 20-session return at most −2% with real yields up at least 0.20 percentage points, or UUP up at least 1% with credit/options stress" : "at least two defensive blocks (gold, credit/options, rates, dollar); one suffices if price is below SMA200 and SMA50 is below SMA200"}. Buy: price above SMA5 and SMA5 above its value two sessions earlier, plus ${r.mode === "gold" ? "gold/SPY 20-session relative return at most zero" : "HY OAS five-session change at most zero, or VIX five-session return negative, or RSP/SPY five-session relative return positive"}${r.mode === "ensemble" ? "; no more than one defensive block may remain" : ""}. Require ${r.persistence} consecutive qualifying sessions for either direction. A qualifying Buy takes precedence. Missing required inputs reset persistence. Hold the previous position otherwise. Inputs use recorded availability dates; retrospective target regions never enter the rule.`,
    risk: "A fixed experimental combination can miss turns or exit during ordinary volatility. Inspect target coverage, unmatched orders and chronological periods as well as returns.",
    overlays: [`sma${r.exit}`, "sma50", "sma200"],
    source: "/turning-points",
  })),
];
