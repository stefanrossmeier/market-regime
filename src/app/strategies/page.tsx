import Link from "next/link";
import { STRATEGIES } from "@/lib/strategies";
import { readDashboard } from "@/lib/storage";
export const dynamic = "force-dynamic";
export const metadata = { title: "Strategy guide · Market Regime Observatory" };
const pct = (v: number | null | undefined) =>
  v == null ? "—" : `${(v * 100).toFixed(1)}%`;
export default async function StrategiesPage() {
  const dashboard = await readDashboard().catch(() => null),
    report = dashboard?.timing;
  return (
    <main className="backtesting-page strategy-guide">
      <Link href="/#timing">Return to daily strategy chart</Link>
      <div className="eyebrow" style={{ marginTop: 30 }}>
        SIGNAL RULES, DECISION CLOCKS & TRADE-OFFS
      </div>
      <h1>Choose the question your strategy asks.</h1>
      <p>
        More indicators do not automatically add certainty. This catalogue
        compares simple daily price rules with cross-market confirmation and a
        buy-and-hold reference. Each strategy has explicit entry and exit rules;
        none is presented as a probability of the next market move.
      </p>
      <section className="panel">
        <h2>Start with the daily 50/200 crossover</h2>
        <p>
          The daily crossover preset uses actual completed{" "}
          <b>daily trading closes</b>. SMA50 is the mean of the last 50 closes;
          SMA200 is the mean of the last 200. A cross above is Buy; a cross
          below is Sell. Equality keeps the previous side. There is no monthly
          aggregation or extra confirmation delay.
        </p>
        <p>
          The chart displays both averages. This is different from the existing
          strategies that compare today’s price with SMA50 or SMA200. A
          crossover can describe a durable trend, but it can also arrive late
          after a fast fall or recovery.
        </p>
        <Link href="/?strategy=ma50-200#timing">
          Open the daily 50/200 crossover
        </Link>
      </section>
      <nav className="strategy-toc" aria-label="Strategy guide contents">
        {STRATEGIES.map((s) => (
          <a key={s.id} href={`#${s.id}`}>
            {s.label}
          </a>
        ))}
      </nav>
      {STRATEGIES.map((s) => {
        const portfolio = report?.portfolios.find(
          (p) => p.rule === s.id && p.sample === "later",
        );
        const scores =
          report?.scores.filter(
            (r) => r.rule === s.id && r.sample === "later" && r.horizon === 63,
          ) || [];
        return (
          <section className="panel" id={s.id} key={s.id}>
            <div className="eyebrow">{s.group}</div>
            <h2>{s.label}</h2>
            <p>{s.summary}</p>
            <h3>Exact handling</h3>
            <p>{s.rules}</p>
            <h3>What can go wrong</h3>
            <p>{s.risk}</p>
            {portfolio ? (
              <>
                <h3>Recorded later-period comparison</h3>
                <p>
                  {portfolio.start} to {portfolio.end}; costs from the active
                  snapshot. Net CAGR <b>{pct(portfolio.cagr)}</b>; maximum
                  drawdown <b>{pct(portfolio.maxDrawdown)}</b>;{" "}
                  {portfolio.orders} orders.
                </p>
                <p>
                  {scores
                    .map(
                      (r) =>
                        `${r.direction}: ${r.wins}/${r.n} nonoverlapping matured 3M events (${pct(r.winRate)})`,
                    )
                    .join(" · ") ||
                    "No event-timing score applies to this benchmark."}
                </p>
              </>
            ) : (
              <p>
                The selected snapshot has no portfolio comparison for this
                strategy. Rebuild or refresh data to calculate it; no result is
                assumed.
              </p>
            )}
            <p>
              <Link href={`/?strategy=${s.id}#timing`}>
                Compare on the chart
              </Link>{" "}
              · <Link href="/backtesting">Read the backtesting method</Link> ·{" "}
              <a href={s.source}>Rule-family context</a>
            </p>
          </section>
        );
      })}
      <section className="panel">
        <h2>Read the evidence without overstating it</h2>
        <p>
          All price averages and channels use completed observations. The
          breakout channel explicitly excludes the current close from the
          reference window; the current completed quote can then break that
          prior range. Signals are dated when the generating quote is available.
          Execution occurs at the first actual SPY close on or after detection.
        </p>
        <p>
          Initial stance seeds are retained for fair portfolio initialization
          but are not counted as crossovers, shown as signal lines, or scored as
          successful events. A strategy holds its last Buy/Sell allocation
          between events. These comparisons hold SPY or cash, with no shorting
          or leverage.
        </p>
        <p>
          The new price alternatives were added after the earlier historical
          results had been inspected. Their parameters were fixed for this
          comparison and are not optimized here. They are exploratory
          retrospective comparisons. Each strategy is a separate, fixed-rule
          comparison.
        </p>
        <p>
          Compare drawdown reduction with missed upside, CAGR and trading costs.
          For individual Buy success, compare with the market’s unconditional
          positive drift. Three-month event wins differ from complete
          exit-and-re-entry performance. Small, dependent samples and
          latest-vintage data do not establish predictive certainty.
        </p>
        <Link href="/backtesting#costs">
          Configure commission, slippage and fixed order fees
        </Link>
      </section>
    </main>
  );
}
