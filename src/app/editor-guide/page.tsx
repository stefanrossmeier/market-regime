import Link from "next/link";
export const metadata = {
  title: "Rule editor guide · Market Regime Observatory",
};
export default function Guide() {
  return (
    <main className="backtesting-page">
      <Link href="/#rule-editor">Return to the rule editor</Link>
      <div className="eyebrow" style={{ marginTop: 30 }}>
        YOUR DEFINITION · DATED EVIDENCE
      </div>
      <h1>Define and understand a market regime.</h1>
      <section className="panel">
        <h2>One chart, one active definition</h2>
        <p>
          The default monthly composite uses six weighted lenses. Buy needs a
          score of at least +35, Sell at most −35, otherwise the candidate is
          Neutral. Two consecutive completed monthly candidates confirm the
          state. A partial month can provide a provisional reading but cannot
          confirm a change.
        </p>
        <p>
          Daily strategies and your own definitions are alternatives in the
          model selector. Selecting one replaces both the chart bands and the
          explanation. Bands begin on the confirmation date. A blank band means
          no regime has yet been confirmed. Click the chart or inspect a date:
          the status, candidate, evidence and source dates all follow the same
          cutoff.
        </p>
      </section>
      <section className="panel">
        <h2>Build a rule</h2>
        <ol>
          <li>Start with the 50/200 example or load a saved definition.</li>
          <li>
            Select features for Buy and Sell. Compare a feature with another
            feature or a number. Group conditions using ALL (AND) or ANY (OR);
            nested groups allow combinations of combinations.
          </li>
          <li>
            Choose the number of consecutive SPX sessions required for
            confirmation, and what to do if neither rule matches.
          </li>
          <li>
            Apply to chart to evaluate the draft. Save and apply preserves the
            definition locally and records the experiment with its data snapshot
            and definition hash.
          </li>
        </ol>
        <p>
          Example: Buy when daily SMA50 is greater than daily SMA200; Sell when
          it is less. Add a separate gold return condition or nest an OR group
          to express alternative evidence. A return threshold of 0.02 means 2%;
          a yield difference threshold of 0.25 means 0.25 percentage points.
        </p>
        <p>
          When both directions match, the candidate defaults to Neutral. You can
          explicitly give Buy or Sell priority with the overlap selector. An
          unresolved rule caused by missing evidence retains the last confirmed
          regime and restarts confirmation. The inspector shows TRUE, FALSE or
          UNKNOWN for each condition. An AND with a known false operand is
          false; an OR with a known true operand is true.
        </p>
      </section>
      <section className="panel">
        <h2>Percentages and the deep-dip example</h2>
        <p>
          Choose Feature ± % to compare with an adjusted reference. Select daily
          SMA200 and enter −25 to use 25% below that average, or 75% of its
          value. Positive offsets mean above the reference. The inspector shows
          the adjusted numeric threshold. For fractional return or distance
          features, choose Percent → decimal and enter 25 to mean 25% (0.25),
          without typing a decimal fraction.
        </p>
        <p>
          The button Example: 25% below SMA200 loads Buy when price ≤ 0.75 ×
          daily SMA200, and Sell when price freshly crosses below daily SMA200.
          It uses one-session confirmation and holds the previous regime between
          triggers. A Buy can therefore remain active during a recovery while
          price is still below the average. Buy takes priority if a single move
          meets both conditions. The priority and all conditions are editable.
          Before the first confirmed state it remains unavailable; otherwise an
          initial no-trigger state is Neutral/cash.
        </p>
        <p>
          A downward crossing needs the previous known price at or above the
          previous SMA200, and the current known price below the current SMA200.
          Percentage-adjusted crossings similarly use each session’s own
          reference; they never compare a previous price with a future average.
          Apply previews the example; Save and apply makes it available as a
          saved definition.
        </p>
      </section>
      <section className="panel">
        <h2>Crossings and confirmation</h2>
        <p>
          Crosses above means the left value was at or below the right value on
          the previous calculation session and is now above it. Crosses below is
          the opposite. Both current and prior operands must be available. A
          crossing is normally a one-session event, so combining a crossing
          condition with several consecutive-session confirmations may never
          confirm. Use sustained greater/less-than conditions for persistent
          regimes.
        </p>
        <p>
          Changing an editor draft does not change the chart. Apply or Save
          evaluates the current draft. Save IDs identify definitions; saving the
          same ID updates that definition while retaining the saved experiment
          reports. Download JSON to version a definition yourself, or paste JSON
          to load it into the editor.
        </p>
      </section>
      <section className="panel">
        <h2>Add symbols and features</h2>
        <p>
          Existing daily, cross-asset and monthly features are available in the
          feature selectors. Source levels include every downloaded and imported
          dataset. Add a trailing feature to calculate a level, moving average,
          return, change, distance from an average, matched ratio, matched
          difference or matched relative return.
        </p>
        <p>
          Moving averages count actual source observations. A return of N
          observations compares the latest level with N observations earlier.
          Ratio and difference features use matching quote dates; relative
          returns require N matching intervals. Source age limits still apply. A
          newly listed fund cannot create observations from before its actual
          history.
        </p>
        <p>
          Add and retrieve registers an optional Yahoo market symbol, such as
          XLK or EFA, and starts the normal update. Once the refresh succeeds it
          is available for feature creation. These symbols use adjusted closes
          and next-day availability; they do not alter the default monthly
          score. CSV imports remain available under Data sources. A failed
          retrieval leaves the input unavailable and reports the failure.
        </p>
      </section>
      <section className="panel">
        <h2>What was known then?</h2>
        <p>
          Each plotted point is a knowledge cutoff. The SPX quote date is
          displayed separately. A monthly feature enters only on its recorded
          decision date, never at the earlier month-end label. A daily source
          must have an observation date no later than the generating SPX quote
          and an availability date no later than the calculation cutoff. No
          centered windows, future values, target labels or subsequent returns
          enter the rule engine.
        </p>
        <p>
          Historical source data uses the latest retrieved provider vintage with
          modeled publication delays. Original historical release vintages are
          not independently verified. Calculations are causal relative to those
          recorded availability assumptions. Trying different definitions on
          history is retrospective research; it does not establish unseen
          prospective performance.
        </p>
      </section>
      <section className="panel">
        <h2>Portfolio meaning and costs</h2>
        <p>
          For custom definitions, Buy holds SPY; Neutral and Sell hold cash. The
          portfolio comparison starts at the first confirmed classification and
          executes at the next available close. It never earns the return of the
          quote that generated the signal. Buy-and-hold is compared over the
          same dates. Current costs use config/backtest.json: commission and
          slippage in basis points per order, a fixed order fee and initial
          capital. Reapply the recipe after changing costs.
        </p>
        <Link href="/backtesting#costs">
          Read execution and cost assumptions
        </Link>
      </section>
    </main>
  );
}
