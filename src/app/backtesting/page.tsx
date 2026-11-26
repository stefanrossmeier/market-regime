import Link from "next/link";
import { readDashboard } from "@/lib/storage";
import { DEFAULT_COSTS } from "@/lib/backtest-config";
export const dynamic = "force-dynamic";
const pct = (n: number) => `${(100 * n).toFixed(1)}%`;
export default async function BacktestingPage() {
  const dashboard = await readDashboard().catch(() => null),
    report = dashboard?.timing,
    costs = report?.costs || DEFAULT_COSTS;
  const results =
    report?.portfolios.filter(
      (p) =>
        p.sample === "later" &&
        [
          "daily-early",
          "daily-confirmed",
          "daily-curve",
          "walk-forward",
          "buy-hold",
        ].includes(p.rule),
    ) || [];
  const passingSells =
    report?.scores.filter(
      (s) =>
        s.sample === "later" &&
        s.horizon === 63 &&
        s.direction === "Sell" &&
        s.n >= 10 &&
        s.winRate! > 0.5 &&
        s.meanEdge! > 0,
    ).length || 0;
  return (
    <main className="backtesting-page">
      <Link href="/#timing">Return to daily signals</Link>
      <div className="eyebrow" style={{ marginTop: 35 }}>
        METHOD, ASSUMPTIONS & MEASURED LIMITS
      </div>
      <h1>How we test market timing</h1>
      <p>
        We ask two different questions: did a signal favour the better asset
        over the following months, and did a complete exit-and-re-entry strategy
        improve the investment journey? A high Buy win rate alone does not
        establish useful timing.
      </p>
      <section className="panel">
        <h2>What is tested</h2>
        <p>
          The original monthly regime remains a slow description of market
          conditions. The daily experiment combines price trend with three
          families: equity participation and cyclical leadership, credit
          deterioration, and options stress. Related equity ratios count as one
          family.
        </p>
        <ul>
          <li>
            <b>Early:</b> Sell below a declining SMA20 with at least one stress
            family. Buy above a rising SMA20 with at least one recovery family.
          </li>
          <li>
            <b>Confirmed:</b> Sell below a declining SMA50 with at least two
            stress families. Buy above a rising SMA20 with at least two recovery
            families.
          </li>
          <li>
            <b>Curve-aware:</b> the confirmed rule, allowing one stress family
            for Sell if 10Y minus 3M inverted within the trailing 252 sessions.
          </li>
        </ul>
        <p>
          Every complete condition must hold on three of five sessions. SMA
          direction is measured over five sessions. Recovery takes precedence if
          a rule’s raw conditions conflict. Missing or stale evidence interrupts
          persistence. Watch markers require two stress families and do not
          place trades.
        </p>
        <p>
          We compare these fixed combinations with SMA50, SMA200, monthly SMA10
          and twelve-month excess momentum. Thresholds were written down before
          this comparison; we do not search a parameter grid for attractive
          historical results.
        </p>
        <details>
          <summary>Exact family thresholds</summary>
          <ul>
            <li>
              Participation stress: RSP/SPY falls at least 2% and IWM/SPY at
              least 3% over 63 sessions, or both XLY/XLP and XLI/XLU fall at
              least 2% over 21 sessions.
            </li>
            <li>
              Participation recovery: RSP/SPY rises at least 1% or IWM/SPY at
              least 2% over 21 sessions.
            </li>
            <li>
              Credit stress/recovery: HY OAS widens at least 0.50pp / narrows at
              least 0.25pp over 20 sessions.
            </li>
            <li>
              Options stress: VIX/VIX3M above one. Recovery: below one and VIX
              below its SMA20. The two indices must refer to the same quote
              date.
            </li>
            <li>
              Curve: 10-year yield minus 3-month yield, measured in percentage
              points. No yield ratio or future recession label enters a
              decision.
            </li>
          </ul>
        </details>
      </section>
      <section className="panel">
        <h2>How future leakage is prevented</h2>
        <p>
          For every historical decision, each input is restricted to
          observations already available at that date. Completed quote bars
          become usable the next calendar day. Daily FRED series use a modeled
          two-business-day delay; monthly Fed funds context uses the fifteenth
          of the following month. Those weekday delays do not reproduce every
          holiday or exact historical release timestamp.
        </p>
        <p>
          Features use trailing windows. Signals appear on detection dates, with
          no backdating to peaks or troughs. The first execution is the first
          actual SPY close on or after detection. The strategy cannot earn the
          return into that execution close.
        </p>
        <p>
          Only the isolated evaluation modules read later returns. Recent
          outcomes remain pending. Tests truncate inputs and alter future
          observations to verify that earlier features and decisions stay
          identical.
        </p>
        <p>
          ETF ratios use adjusted closes. The provider may revise its historical
          data, so this remains a latest-vintage reconstruction rather than a
          verified original-vintage simulation. Runs preserve raw inputs,
          hashes, settings and results. VIX3M uses the Cboe series distributed
          by FRED from December 2007; Yahoo’s earlier pre-launch observations
          are excluded.
        </p>
        <p>
          Full baseline history starts {dashboard?.commonStart || "1997-01-02"}.
          Extended comparisons begin{" "}
          {report?.comparisonStart || "when all families are available"}; we do
          not fabricate missing early participation or options evidence.
        </p>
      </section>
      <section className="panel">
        <h2>Individual signal outcomes</h2>
        <p>
          Primary horizon: 63 subsequent trading observations, approximately
          three months. The dashboard also shows 21 and 126. A Buy wins if SPY’s
          adjusted return beats cash after the configured round-trip allowance.
          A Sell wins if cash beats SPY after that allowance. A zero edge is not
          a win.
        </p>
        <p>
          The event cash comparator freezes the DFF rate already known at
          detection and compounds over the actual calendar interval. This makes
          each outcome a simple fixed-horizon comparison. It is distinct from
          the portfolio’s daily updating cash rate.
        </p>
        <p>
          To avoid counting repeated versions of the same move, the scorecard
          retains the first event, then waits until its horizon ends before
          counting another event for that rule, direction and sample. All
          detections remain visible and downloadable, including losses,
          overlapping events and pending outcomes.
        </p>
        <p>
          We also show how much drawdown had already occurred when a signal
          fired, and the worst decline and best advance after execution. These
          are retrospective diagnostics, never inputs to signal generation.
        </p>
      </section>
      <section className="panel">
        <h2>The complete long-or-cash strategy</h2>
        <p>
          Each comparison initializes from the last same-rule signal already
          known before its start; only a rule with no prior signal defaults to
          SPY. A Sell moves the whole position to cash; Buy reinvests it. There
          is no leverage or shorting. Repeated same-direction alerts do not
          create extra orders. Each actual buy or sell incurs an order cost.
        </p>
        <p>
          Cash earns the latest nonstale DFF rate known at the beginning of each
          interval, compounded over calendar days. SPY adjusted closes
          approximate reinvested dividends. All strategies and buy-and-hold use
          identical dates and starting capital. Both pay any initial entry cost;
          final holdings are marked to market without a forced liquidation.
        </p>
        <p>
          CAGR measures annualized compounded growth; maximum drawdown measures
          the deepest decline from the portfolio’s preceding high. We also
          report time invested, order count and costs. Lower drawdown
          accompanied by lower CAGR is a trade-off, not automatic
          outperformance.
        </p>
      </section>
      <section className="panel">
        <h2>Chronological comparisons and selection</h2>
        <p>
          Design sample: before 2015. Later sample: 2015 onward. Portfolio
          wealth resets independently at that boundary, with initial stance
          taken from already-known same-rule history. Event windows are assigned
          by detection date and can mature across the boundary. Historical
          charts were already inspected, so the later sample is retrospective
          and must not be called unseen out-of-sample validation.
        </p>
        <p>
          The separate backward-selected comparison chooses Buy and Sell rules
          independently on 1 January 2015, 2020 and 2025. It may use only
          63-session outcomes that became available strictly before that
          selection date. Eligibility requires six nonoverlapping training
          events, more than 50% wins and positive average net edge. Eligible
          rules are ranked by mean edge with a fixed tie order.
        </p>
        <p>
          If no rule qualifies for a direction, that fold emits no signals for
          that direction; it does not invent a fallback exit. Holdings carry
          across folds. Opposite selected triggers on the same day cancel. The
          selection audit lists its chosen rules and last available training
          outcomes. Six events is an exploratory floor with substantial
          uncertainty.
        </p>
      </section>
      <section className="panel" id="costs">
        <h2>Set your order costs</h2>
        <p>
          Edit <code>config/backtest.json</code> in the project folder. The
          following are the settings recorded in the displayed snapshot:
        </p>
        <pre>{JSON.stringify(costs, null, 2)}</pre>
        <ul>
          <li>
            <code>commissionBps</code>: percentage commission per actual order,
            in basis points. One basis point is 0.01%.
          </li>
          <li>
            <code>slippageBps</code>: additional assumed spread and execution
            slippage per order. Avoid counting the same spread twice.
          </li>
          <li>
            <code>fixedFeePerOrder</code>: a fixed fee in the portfolio
            currency, charged on every actual buy or sell.
          </li>
          <li>
            <code>initialCapital</code>: starting portfolio value. Fixed fees
            therefore matter more for smaller portfolios.
          </li>
          <li>
            <code>currency</code>: reporting label. This experiment assumes USD
            assets and cash; changing the label performs no foreign-exchange
            conversion.
          </li>
        </ul>
        <p>
          For an order value of 10,000, a 5bp commission, 2bp slippage and fixed
          fee of 1 produce a cost of 8: 10,000 × 0.0007 + 1. A full sell-and-buy
          cycle incurs two orders.
        </p>
        <p>
          The continuous portfolio charges the percentage component against its
          actual current value and adds the fixed fee. Individual event scoring
          uses two orders at the configured initial capital as a round-trip
          allowance.
        </p>
        <p>After editing, run:</p>
        <pre>{`cd ~/repos/market-regime-observatory\nnpm run rebuild`}</pre>
        <p>
          That recomputes the backtest from the retained bronze data without
          downloading again. Alternatively use Refresh data to download and
          recompute together. The new snapshot records the settings; previous
          runs retain their original assumptions. Reload the page after the
          rebuild completes. A server restart is not needed for cost changes.
        </p>
        <p>
          For additional examples and sensitivity checks, see{" "}
          <code>docs/backtest-costs.md</code> in the repository.
        </p>
      </section>
      <section className="panel">
        <h2>What the current experiment shows</h2>
        <p>
          Snapshot {dashboard?.asOf || "not available"}; later comparison ends{" "}
          {report?.comparisonEnd || "when data becomes available"}. The fixed
          daily rules reduce drawdown in some cases,{" "}
          {passingSells
            ? `and ${passingSells} Sell comparisons currently clear the >50%, positive-edge, ten-event screen. This still requires stronger validation.`
            : "but the current test does not establish a Sell rule that is economically correct more often than wrong over three months."}
        </p>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Strategy</th>
                <th>CAGR after costs</th>
                <th>Maximum drawdown</th>
              </tr>
            </thead>
            <tbody>
              {results.map((p) => (
                <tr key={p.rule}>
                  <td>{p.label}</td>
                  <td>{pct(p.cagr)}</td>
                  <td>{pct(p.maxDrawdown)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          The equity market’s positive drift gives Buy signals a high base rate.
          Passing a 50% screen alone is insufficient. We retain failed
          combinations and compare with buy-and-hold, rather than presenting
          only the best historical result.
        </p>
        <p>
          Limits include small and correlated event samples, fixed threshold
          choices, latest-vintage data, approximate release delays, close-based
          execution, a cash-rate proxy and simplified fees. Taxes, broker
          minimum commissions, currency conversion and intraday liquidity are
          not simulated.
        </p>
        <p>
          Primary context:{" "}
          <a href="https://www.newyorkfed.org/research/capital_markets/ycfaq">
            New York Fed yield-curve methodology
          </a>
          ,{" "}
          <a href="https://www.cboe.com/tradable-products/vix/term-structure">
            Cboe volatility term structure
          </a>
          , and{" "}
          <a href="https://fred.stlouisfed.org/series/VXVCLS">
            Cboe VIX3M history through FRED
          </a>
          .
        </p>
      </section>
    </main>
  );
}
