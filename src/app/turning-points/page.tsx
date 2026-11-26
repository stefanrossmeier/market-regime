import Link from "next/link";
import { readDashboard } from "@/lib/storage";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Turning-point experiment · Market Regime Observatory",
};
const pct = (v: number | null | undefined) =>
  v == null ? "—" : `${(v * 100).toFixed(1)}%`;
export default async function TurningPoints({
  searchParams,
}: {
  searchParams: Promise<{ reversal?: string }>;
}) {
  const d = await readDashboard().catch(() => null),
    r = d?.turns,
    query = await searchParams,
    requested = Number(query.reversal),
    reversal = [0.1, 0.15, 0.2].includes(requested) ? requested : 0.15,
    set = r?.targets.find((s) => s.reversal === reversal),
    assessment = r?.assessments.find(
      (a) => a.reversal === reversal && a.buyDistance === 0.08,
    );
  const scores = assessment?.scores.filter((s) => s.period === "all") || [];
  return (
    <main className="backtesting-page">
      <Link href="/#timing">Return to daily signals</Link>
      <div className="eyebrow" style={{ marginTop: 30 }}>
        DEFINED REGIONS · FIXED RULES · COMPLETE AUDIT
      </div>
      <h1>Test where a trade should happen.</h1>
      <p>
        The question is whether signals arrive near a major peak or trough and
        avoid unnecessary orders elsewhere. We define the wanted regions
        retrospectively, then assess independently calculated trading decisions
        against them. The two calculations have separate inputs and separate
        modules.
      </p>
      <section className="panel">
        <h2>The desired regions</h2>
        <p>
          A {pct(reversal)} later decline identifies a preceding peak; a{" "}
          {pct(reversal)} later rise identifies a preceding trough. The
          reference records the extreme date and the later confirmation date.
          The final unfinished extreme remains pending. Only reversals confirmed
          within 126 sessions enter the timing assessment.
        </p>
        <p>
          Sell region: 21 sessions before through 5 after the peak, with actual
          execution within 5% of its price. Buy region: 3 before through 21
          after the trough, within 8% of its price. The dashboard also offers
          15% Buy-distance sensitivity. These tolerances describe the research
          goal, not a guarantee that a completed daily quote can provide an
          executable trade inside it.
        </p>
        <div className="timing-downloads">
          {[0.1, 0.15, 0.2].map((n) => (
            <Link key={n} href={`/turning-points?reversal=${n}`}>
              {pct(n)} reversal reference
            </Link>
          ))}
        </div>
        <p>
          Changing a reference or tolerance changes the assessment only. It
          never recalculates a rule using target dates.
        </p>
      </section>
      <section className="panel">
        <h2>Assets and evidence</h2>
        <p>
          The existing price, gold, credit, volatility and participation series
          are joined by IEF (intermediate Treasuries), TLT (long Treasuries),
          UUP (a dollar-futures basket proxy) and DFII10 (ten-year real Treasury
          yield). Treasury prices help distinguish flight-to-safety from rate
          pressure. UUP is a market quote proxy with fund/roll effects; it is
          not a broad economic dollar index.
        </p>
        <p>
          Adjusted ETF prices, gold/SPY relative strength, HY changes,
          VIX/VIX3M, bond returns, dollar returns, real-yield changes and
          SMA50/SMA200 context form explicit compound blocks. Every input is
          restricted to its observation and available date. Relative-price
          endpoints and options quotes are matched by date. Missing evidence
          interrupts confirmation.
        </p>
        <p>
          Full baseline history remains {d?.commonStart || "1997-01-02"}. Shared
          cross-asset assessment starts{" "}
          {r?.coverageStart || "when all inputs are available"}. Earlier data
          remains visible, and absent ETF histories are not invented.
        </p>
      </section>
      <section className="panel">
        <h2>Sixteen fixed combinations</h2>
        <p>
          Four evidence modes, two exit averages (10/50 sessions), and one/three
          consecutive confirmations. Gold mode requires gold trend and relative
          strength. Credit/options mode uses widening spreads or options stress.
          Cross-asset mode combines paired evidence such as gold with stress,
          Treasuries with options stress, or bonds falling while real yields
          rise. Ensemble mode requires multiple blocks, with slow SMA50/SMA200
          context.
        </p>
        <p>
          Recovery uses price above rising SMA5 with gold relative relief or
          improving credit/options/participation, depending on the mode. Each
          strategy holds its last allocation until its own opposing condition
          confirms. Initialization is recorded separately and does not count as
          a signal. Parameters were fixed before this experiment was measured;
          no label-trained model or parameter expansion is used.
        </p>
        <Link href="/strategies">
          Read each candidate in the strategy catalogue
        </Link>
      </section>
      <section className="panel">
        <h2>Count trades where they actually execute</h2>
        <p>
          The assessment uses actual position-changing portfolio orders at the
          first available SPY close on or after detection. Repeated alerts do
          not add trades. Each target and order can match once. Chronological
          matching maximizes the number of matched regions, then minimizes
          timing and price distance; it does not count several alerts as several
          successful predictions of one turn.
        </p>
        <p>
          Orders need 147 later sessions before classification. Target coverage
          ends another 21 sessions earlier so complete matching opportunities
          are available. Recent orders remain pending rather than being called
          false alarms. Current mature-order boundary:{" "}
          {r?.matureOrderThrough || "unavailable"}; target-coverage boundary:{" "}
          {r?.matureTargetThrough || "unavailable"}.
        </p>
        <p>
          We also measure how much of each labelled decline was actually spent
          in cash and how much of each recovery was spent invested. This checks
          an early exit followed by premature re-entry. CAGR, drawdown, turnover
          and configured order costs remain separate economic assessments.
        </p>
      </section>
      <section className="panel">
        <h2>Chronological evidence and interpretation</h2>
        <p>
          Compare the same fixed rules before 2015, 2015–2019, 2020–2023 and
          from 2024 onward. Every result is retrospective. The dashboard retains
          all candidates, misses and orders elsewhere. Evidence contrasts show
          how often fixed feature conditions occurred inside and outside desired
          regions; they do not fit a trading model or alter its thresholds.
        </p>
        <p>
          The first strict-region experiment does not establish a rule that
          trades only near major turns. Gold confirmation can reduce exits while
          also reducing target coverage. A high fraction of time protected
          during a decline is different from a precisely located first exit.
          Broadening tolerances can change the score without improving a signal.
        </p>
        <p>
          There are only a small number of major turns. Historical target
          agreement, especially after inspecting many rules, is not a
          current-event success probability. The next useful evidence is whether
          a fixed rule behaves consistently across periods and new observations.
        </p>
      </section>
      <section className="panel">
        <h2>Reference dates across the available history</h2>
        <p>
          Snapshot {d?.asOf || "unavailable"}. These dates are retrospective
          annotations, never trade inputs.
        </p>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Extreme date</th>
                <th>Wanted side</th>
                <th>Later confirmation</th>
                <th>Window shown on chart</th>
                <th>Assessment status</th>
              </tr>
            </thead>
            <tbody>
              {set?.targets
                .filter((t) => t.date >= (d?.commonStart || "1997-01-01"))
                .map((t) => (
                  <tr key={t.id}>
                    <td>{t.date}</td>
                    <td>{t.direction}</td>
                    <td>{t.confirmedDate}</td>
                    <td>
                      {t.regionStart} to {t.regionEnd}
                    </td>
                    <td>
                      {r?.coverageStart && t.date < r.coverageStart
                        ? "Outside shared asset coverage"
                        : !t.scorable
                          ? "Longer confirmation interval"
                          : r?.matureTargetThrough &&
                              t.date <= r.matureTargetThrough
                            ? "Mature reference"
                            : "Recent reference"}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {set?.pending && (
          <p>
            Unconfirmed extreme: {set.pending.date}. Its possible{" "}
            {set.pending.direction} region is not a confirmed reference.
          </p>
        )}
      </section>
      <section className="panel">
        <h2>Reproduce and inspect</h2>
        <p>
          Use Refresh data for fresh observations, or{" "}
          <code>npm run rebuild</code> to hold bronze data fixed. The protocol,
          fixed candidate definitions, reference targets, all order matches,
          feature contrasts and portfolio summaries are stored with the gold
          snapshot. CSV exports include targets, scores, orders and dated
          cross-asset features.
        </p>
        <p>
          Signal engines have no imports from reference-target or evaluation
          modules. Tests truncate all asset series and alter future observations
          to verify earlier decisions stay identical; they also check
          confirmation dates, one-to-one matching, price tolerances, pending
          outcomes and actual position coverage.
        </p>
        <p>
          Historical release timing uses the source-specific availability
          assumptions recorded by the system. Original provider vintages are not
          independently verified; the reports are reconstructed from retrieved
          histories. <Link href="/backtesting#costs">Order-cost settings</Link>{" "}
          and the complete <Link href="/backtesting">backtesting method</Link>{" "}
          remain applicable.
        </p>
        <p>
          Primary source context:{" "}
          <a href="https://www.ishares.com/us/products/239456/ishares-7-10-year-treasury-bond-etf-ief">
            IEF
          </a>
          ,{" "}
          <a href="https://www.ishares.com/us/products/239454/ishares-20-year-treasury-bond-etf">
            TLT
          </a>
          , <a href="https://fred.stlouisfed.org/series/DFII10">DFII10</a>,{" "}
          <a href="https://www.federalreserve.gov/releases/H10/">
            H.10 release timing
          </a>
          .
        </p>
      </section>
    </main>
  );
}
