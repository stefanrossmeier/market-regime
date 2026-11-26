"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ReferenceArea,
  Legend,
} from "recharts";
import { STRATEGIES } from "@/lib/strategies";
import TurningResearch from "./turning-research";
import type { TurnResearch } from "@/lib/turn-evaluation";
import type { TimingReport } from "@/lib/backtesting";
const pct = (n: number | null | undefined) =>
  n == null ? "—" : `${(n * 100).toFixed(1)}%`;
const num = (n: number | null | undefined) => (n == null ? "—" : n.toFixed(2));
const day = (n: number) => new Date(n).toISOString().slice(0, 10);
const tick = (n: number) =>
  new Date(n).toLocaleDateString("en-GB", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
const familyLabel = (b: boolean | null) =>
  b === null ? "Unavailable" : b ? "Present" : "Absent";
function FeatureChart({
  rows,
  fields,
  threshold,
  title,
  unit,
}: {
  rows: Record<string, number | null>[];
  fields: { key: string; label: string; color: string }[];
  threshold: number;
  title: string;
  unit: string;
}) {
  return (
    <div className="timing-feature-chart">
      <h3>{title}</h3>
      <ResponsiveContainer width="100%" height={180}>
        <ComposedChart
          data={rows}
          margin={{ left: 0, right: 15, top: 8, bottom: 0 }}
        >
          <CartesianGrid stroke="#e8edf1" vertical={false} />
          <XAxis
            type="number"
            dataKey="ts"
            domain={["dataMin", "dataMax"]}
            tickFormatter={tick}
            minTickGap={60}
          />
          <YAxis width={48} tickFormatter={(v) => Number(v).toFixed(1)} />
          <Tooltip
            labelFormatter={(v) => day(Number(v))}
            formatter={(v, name) => [
              `${Number(v).toFixed(2)}${unit}`,
              String(name),
            ]}
          />
          <ReferenceLine y={threshold} stroke="#b37b24" strokeDasharray="4 3" />
          {fields.map((f) => (
            <Line
              key={f.key}
              name={f.label}
              dataKey={f.key}
              stroke={f.color}
              dot={false}
              strokeWidth={1.5}
              isAnimationActive={false}
              connectNulls={false}
            />
          ))}
          <Legend />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
export default function TimingPanel({
  report,
  baseRates,
  turns,
}: {
  report: TimingReport;
  turns?: TurnResearch;
  baseRates: { horizon: number; n: number; buyWinRate: number | null }[];
}) {
  const [rule, setRule] = useState("ma50-200"),
    [range, setRange] = useState("5Y"),
    [date, setDate] = useState(""),
    [horizon, setHorizon] = useState(63),
    [sample, setSample] = useState<"design" | "later">("later"),
    [watches, setWatches] = useState(false),
    [showTargets, setShowTargets] = useState(true),
    [reversal, setReversal] = useState(0.15),
    [buyDistance, setBuyDistance] = useState(0.08);
  const definitions = STRATEGIES;
  const definition = definitions.find((s) => s.id === rule)!;
  useEffect(() => {
    const selected = new URLSearchParams(window.location.search).get(
      "strategy",
    );
    if (selected && STRATEGIES.some((s) => s.id === selected))
      setRule(selected);
  }, []);
  const chooseStrategy = (id: string) => {
    setRule(id);
    const url = new URL(window.location.href);
    url.searchParams.set("strategy", id);
    window.history.replaceState(window.history.state, "", url);
  };
  const chartRows = useMemo(() => {
    const n =
      range === "All" ? report.rows.length : Number(range.slice(0, -1)) * 252;
    const selected = /^\d{4}$/.test(range)
      ? report.rows.filter(
          (r) =>
            r.date >= range + "-01-01" && r.date < Number(range) + 1 + "-01-01",
        )
      : report.rows.slice(-n);
    return selected.map((r) => ({
      ts: Date.parse(r.date),
      price: r.price,
      ...r.features,
      bufferUpper: r.features.sma200 == null ? null : r.features.sma200 * 1.01,
      bufferLower: r.features.sma200 == null ? null : r.features.sma200 * 0.99,
      rspPct:
        r.features.rsp_spy_63 == null ? null : r.features.rsp_spy_63 * 100,
      iwmPct:
        r.features.iwm_spy_63 == null ? null : r.features.iwm_spy_63 * 100,
    }));
  }, [range, report]);
  const row = date
    ? report.rows.filter((r) => r.date <= date).at(-1)
    : report.rows.at(-1);
  const visible = report.events.filter(
    (e) =>
      e.rule === rule &&
      !e.initial &&
      chartRows.length &&
      Date.parse(e.date) >= chartRows[0].ts &&
      Date.parse(e.date) <= chartRows.at(-1)!.ts,
  );
  const lastEvent = visible.at(-1);
  const targetSet = turns?.targets.find((s) => s.reversal === reversal);
  const targetRegions = (targetSet?.targets || []).filter(
    (t) =>
      t.scorable &&
      chartRows.length &&
      Date.parse(t.regionEnd) >= chartRows[0].ts &&
      Date.parse(t.regionStart) <= chartRows.at(-1)!.ts,
  );
  const scores = report.scores.filter(
    (s) => s.horizon === horizon && s.sample === sample,
  );
  const portfolios = report.portfolios.filter((p) => p.sample === sample);
  const selectedPortfolio = portfolios.find((p) => p.rule === rule),
    benchmark = portfolios.find((p) => p.rule === "buy-hold");
  const wealth =
    benchmark?.curve.map((p, i) => ({
      ts: Date.parse(p.date),
      market: 100 * p.wealth,
      strategy: selectedPortfolio?.curve[i]
        ? 100 * selectedPortfolio.curve[i].wealth
        : null,
    })) || [];
  const selectedScores = scores.filter((s) => s.rule === rule);
  const baseline = baseRates.find((b) => b.horizon === horizon);
  const sellPass = report.scores.filter(
    (s) =>
      s.sample === "later" &&
      s.horizon === 63 &&
      s.direction === "Sell" &&
      s.n >= 10 &&
      s.winRate! > 0.5 &&
      s.meanEdge! > 0,
  );
  if (!row) return null;
  const f = row.features;
  const recent = visible.slice(-30).reverse();
  return (
    <section className="panel timing-panel" id="timing">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">
            DAILY TIMING · PARTICIPATION, CREDIT & OPTIONS
          </div>
          <h2>Earlier warnings. Explicit recovery signals.</h2>
          <p>
            Fixed experimental combinations, measured against cash and
            buy-and-hold. Each strategy follows its own decision clock.
          </p>
        </div>
        <Link className="text-button" href="/backtesting">
          How backtesting works
        </Link>
      </div>
      <div className="timing-notice">
        <b>
          {sellPass.length
            ? `${sellPass.length} Sell comparisons clear the 3M screen.`
            : "No Sell combination yet clears the 3M economic screen."}
        </b>{" "}
        A smaller strategy drawdown can still come with many false exits and
        lower returns. All triggers remain visible.
      </div>
      <div className="timing-controls">
        <label>
          Strategy
          <select
            value={rule}
            onChange={(e) => chooseStrategy(e.target.value)}
            aria-label="Daily signal combination"
          >
            {[...new Set(definitions.map((s) => s.group))].map((group) => (
              <optgroup key={group} label={group}>
                {definitions
                  .filter((s) => s.group === group)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="range-control" aria-label="Daily chart range">
          {["3Y", "5Y", "10Y", "All", "2008", "2020", "2022"].map((v) => (
            <button
              key={v}
              className={range === v ? "active" : ""}
              aria-pressed={range === v}
              onClick={() => {
                setRange(v);
                setDate(
                  /^\d{4}$/.test(v)
                    ? report.rows.filter((r) => r.date.startsWith(v)).at(-1)
                        ?.date || ""
                    : "",
                );
              }}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      <div className="strategy-description">
        <h3>{definition.label}</h3>
        <p>{definition.summary}</p>
        <p className="secondary-text">{definition.risk}</p>
        <Link href={`/strategies#${rule}`}>
          Read the strategy rules and trade-offs
        </Link>
      </div>
      <p className="timing-caption">
        {lastEvent ? (
          <>
            Last trigger in this window:{" "}
            <span className={`badge ${lastEvent.direction.toLowerCase()}`}>
              {lastEvent.direction}
            </span>{" "}
            {lastEvent.date}.{" "}
          </>
        ) : null}
        Extended evidence starts{" "}
        {report.firstAvailable || "when all inputs become available"}; earlier
        price history is retained. Green lines = Buy, red = Sell.
      </p>
      <div
        className="timing-price"
        role="img"
        aria-label="Daily S&P 500 with selected buy and sell detections"
      >
        <ResponsiveContainer width="100%" height={350}>
          <ComposedChart
            data={chartRows}
            margin={{ left: 5, right: 22, top: 15, bottom: 5 }}
            onClick={(state) => {
              if (state?.activeLabel) setDate(day(Number(state.activeLabel)));
            }}
          >
            <CartesianGrid stroke="#e5ebf0" vertical={false} />
            <XAxis
              type="number"
              dataKey="ts"
              domain={["dataMin", "dataMax"]}
              tickFormatter={tick}
              minTickGap={65}
            />
            <YAxis
              width={65}
              scale="log"
              domain={["auto", "auto"]}
              tickFormatter={(v) =>
                Number(v).toLocaleString("en-GB", { maximumFractionDigits: 0 })
              }
            />
            <Tooltip
              labelFormatter={(v) => day(Number(v))}
              formatter={(v, name) => [num(Number(v)), String(name)]}
            />
            <Line
              dataKey="price"
              name="S&P 500"
              stroke="#19394c"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
            {definition.overlays.map((key, i) => (
              <Line
                key={key}
                dataKey={key}
                name={key.replace("sma", "SMA").replaceAll("_", " ")}
                stroke={["#d18b32", "#647ac4", "#5b9586"][i % 3]}
                strokeWidth={1.5}
                dot={false}
                isAnimationActive={false}
                connectNulls={false}
              />
            ))}
            {showTargets &&
              targetRegions.map((t) => (
                <ReferenceArea
                  key={t.id}
                  x1={Math.max(Date.parse(t.regionStart), chartRows[0].ts)}
                  x2={Math.min(Date.parse(t.regionEnd), chartRows.at(-1)!.ts)}
                  fill="#8996a3"
                  fillOpacity={0.13}
                  strokeOpacity={0}
                />
              ))}
            {visible.map((e) => (
              <ReferenceLine
                key={e.rule + e.date + e.direction}
                x={Date.parse(e.date)}
                stroke={e.direction === "Buy" ? "#13886b" : "#cf4a55"}
                strokeOpacity={0.8}
                strokeDasharray="3 3"
              />
            ))}
            {watches &&
              report.rows
                .filter(
                  (r, i, a) =>
                    r.watch &&
                    !a[i - 1]?.watch &&
                    r.date >= day(chartRows[0].ts),
                )
                .map((r) => (
                  <ReferenceLine
                    key={r.date}
                    x={Date.parse(r.date)}
                    stroke="#b37b24"
                    strokeOpacity={0.45}
                  />
                ))}
            <Legend />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {turns && (
        <div className="timing-controls">
          <label>
            <input
              type="checkbox"
              checked={showTargets}
              onChange={(e) => setShowTargets(e.target.checked)}
            />{" "}
            Show retrospective target regions
          </label>
          <a className="text-button" href="#turn-research">
            Inspect region coverage and orders elsewhere
          </a>
        </div>
      )}
      {turns && (
        <p className="timing-caption">
          Gray bands mark retrospective {pct(reversal)} reversal regions, not
          trading inputs. Colored lines are signal detection dates; the region
          audit measures actual execution dates. Baseline price history remains
          available before the cross-asset comparison starts.
        </p>
      )}
      <div className="timing-controls">
        <label>
          <input
            type="checkbox"
            checked={watches}
            onChange={(e) => setWatches(e.target.checked)}
          />{" "}
          Show early deterioration watches in amber
        </label>
        <form
          className="controls"
          key={row.date}
          onSubmit={(e) => {
            e.preventDefault();
            const requested = String(
              new FormData(e.currentTarget).get("evidenceDate") || "",
            );
            const closest = report.rows
              .filter((r) => r.date <= requested)
              .at(-1);
            if (closest) setDate(closest.date);
          }}
        >
          <label>
            Inspect evidence as known on
            <input
              type="date"
              name="evidenceDate"
              aria-label="Inspect daily evidence date"
              defaultValue={row.date}
              min={report.rows[0].date}
              max={report.rows.at(-1)!.date}
              required
            />
          </label>
          <button type="submit" className="text-button">
            Inspect date
          </button>
        </form>
      </div>
      <p className="timing-caption">
        Evidence on {row.date}, SPX observation {row.observationDate}. Options
        quotes matched to {row.inputDates.vix3m || "unavailable"}; credit
        observation {row.inputDates.hy_oas || "unavailable"}. Drawdown from
        trailing 252-session peak already incurred: <b>{pct(f.drawdown252)}</b>.
      </p>
      <div className="timing-families">
        <article>
          <h3>Equity participation</h3>
          <p>
            Stress: <b>{familyLabel(row.stress.equity)}</b> · Recovery:{" "}
            <b>{familyLabel(row.recovery.equity)}</b>
          </p>
          <dl>
            <dt>RSP / SPY · 63 sessions</dt>
            <dd>{pct(f.rsp_spy_63)}</dd>
            <dt>IWM / SPY · 63 sessions</dt>
            <dd>{pct(f.iwm_spy_63)}</dd>
            <dt>XLY / XLP · 21 sessions</dt>
            <dd>{pct(f.xly_xlp_21)}</dd>
            <dt>XLI / XLU · 21 sessions</dt>
            <dd>{pct(f.xli_xlu_21)}</dd>
          </dl>
          <p>Related equity ratios count as one family.</p>
        </article>
        <article>
          <h3>Credit deterioration</h3>
          <p>
            Stress: <b>{familyLabel(row.stress.credit)}</b> · Recovery:{" "}
            <b>{familyLabel(row.recovery.credit)}</b>
          </p>
          <strong>{num(f.hy_change_20)}pp</strong>
          <p>
            HY spread change over 20 sessions. Stress ≥+0.50pp; recovery
            ≤−0.25pp.
          </p>
        </article>
        <article>
          <h3>Options stress</h3>
          <p>
            Stress: <b>{familyLabel(row.stress.options)}</b> · Recovery:{" "}
            <b>{familyLabel(row.recovery.options)}</b>
          </p>
          <strong>{num(f.vix_term_ratio)}</strong>
          <p>
            VIX / VIX3M. Stress above 1. Recovery below 1 with VIX below its
            SMA20.
          </p>
        </article>
        <article>
          <h3>10Y minus 3M</h3>
          <strong>{num(f.curve_10y3m_pp)}pp</strong>
          <p>
            10Y {num(f.yield_10y)}% − 3M {num(f.yield_3m)}%.
          </p>
          <p>
            Inverted in trailing 252 sessions:{" "}
            <b>
              {f.curve_inverted_last252 == null
                ? "unavailable"
                : f.curve_inverted_last252
                  ? "Yes"
                  : "No"}
            </b>
            . Only the curve-aware candidate uses this condition.
          </p>
        </article>
      </div>
      <details className="timing-details">
        <summary>Inspect daily feature history</summary>
        <div className="timing-feature-grid">
          <FeatureChart
            rows={chartRows}
            title="Participation relative to SPY · 63 sessions"
            fields={[
              { key: "rspPct", label: "RSP / SPY", color: "#286f93" },
              { key: "iwmPct", label: "IWM / SPY", color: "#a46d28" },
            ]}
            threshold={0}
            unit="%"
          />
          <FeatureChart
            rows={chartRows}
            title="HY spread change · 20 sessions"
            fields={[
              { key: "hy_change_20", label: "Credit change", color: "#b64e60" },
            ]}
            threshold={0.5}
            unit="pp"
          />
          <FeatureChart
            rows={chartRows}
            title="Options term structure · matched dates"
            fields={[
              { key: "vix_term_ratio", label: "VIX / VIX3M", color: "#7961a5" },
            ]}
            threshold={1}
            unit=""
          />
          <FeatureChart
            rows={chartRows}
            title="Treasury spread · 10Y minus 3M"
            fields={[
              { key: "curve_10y3m_pp", label: "10Y − 3M", color: "#168571" },
            ]}
            threshold={0}
            unit="pp"
          />
        </div>
      </details>
      {turns && chartRows.length > 0 && (
        <TurningResearch
          report={turns}
          selectedDate={row.date}
          onInspect={setDate}
          rule={rule}
          reversal={reversal}
          buyDistance={buyDistance}
          onReversal={setReversal}
          onBuyDistance={setBuyDistance}
          onChoose={chooseStrategy}
          from={day(chartRows[0].ts)}
          to={day(chartRows.at(-1)!.ts)}
        />
      )}
      <div className="scorecard-heading">
        <div>
          <h3>What would these signals have done?</h3>
          <p>
            Same dates for every strategy. Long SPY or cash; trade at the next
            available close.
          </p>
        </div>
        <div className="range-control" aria-label="Backtest period">
          {(["design", "later"] as const).map((v) => (
            <button
              key={v}
              className={sample === v ? "active" : ""}
              aria-pressed={sample === v}
              onClick={() => setSample(v)}
            >
              {v === "design" ? "Before 2015" : "2015 onward"}
            </button>
          ))}
        </div>
      </div>
      <p className="timing-caption">
        {benchmark?.start} to {benchmark?.end}. Costs per order:{" "}
        {report.costs.commissionBps}bp commission + {report.costs.slippageBps}bp
        slippage + {report.costs.fixedFeePerOrder} {report.costs.currency} fixed
        fee. Initial capital {report.costs.initialCapital.toLocaleString()}{" "}
        {report.costs.currency}.{" "}
        <Link href="/backtesting#costs">Change cost assumptions</Link>.
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Strategy</th>
              <th>CAGR</th>
              <th>Maximum drawdown</th>
              <th>Time invested</th>
              <th>Orders</th>
              <th>Total costs</th>
            </tr>
          </thead>
          <tbody>
            {portfolios.map((p) => (
              <tr
                key={p.rule}
                className={p.rule === rule ? "timing-selected" : ""}
              >
                <td>
                  <button
                    className="text-button"
                    onClick={() => chooseStrategy(p.rule)}
                  >
                    {p.label}
                  </button>
                </td>
                <td>{pct(p.cagr)}</td>
                <td>{pct(p.maxDrawdown)}</td>
                <td>{pct(p.exposure)}</td>
                <td>{p.orders}</td>
                <td>
                  {p.costsPaid.toFixed(2)} {report.costs.currency}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {selectedPortfolio && (
        <div className="timing-wealth">
          <h3>Growth of 100 · selected strategy and buy-and-hold</h3>
          <p className="timing-caption">
            The wealth curve is sampled every five sessions; statistics use all
            daily closes.
          </p>
          <ResponsiveContainer width="100%" height={230}>
            <ComposedChart data={wealth}>
              <CartesianGrid stroke="#e5ebf0" vertical={false} />
              <XAxis
                type="number"
                dataKey="ts"
                domain={["dataMin", "dataMax"]}
                tickFormatter={tick}
                minTickGap={65}
              />
              <YAxis width={55} />
              <Tooltip
                labelFormatter={(v) => day(Number(v))}
                formatter={(v, name) => [num(Number(v)), String(name)]}
              />
              <Line
                dataKey="market"
                name="Buy and hold"
                stroke="#9aaeb8"
                dot={false}
                isAnimationActive={false}
              />
              <Line
                dataKey="strategy"
                name="Selected strategy"
                stroke="#168571"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
              <Legend />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      <div className="scorecard-heading">
        <div>
          <h3>Individual signals · selected combination</h3>
          <p>
            Independent nonoverlapping event windows; these differ from the
            exit-and-re-entry portfolio above.
          </p>
        </div>
        <div className="range-control" aria-label="Daily outcome horizon">
          {[21, 63, 126].map((n, i) => (
            <button
              key={n}
              className={horizon === n ? "active" : ""}
              aria-pressed={horizon === n}
              onClick={() => setHorizon(n)}
            >
              {["1M", "3M", "6M"][i]}
            </button>
          ))}
        </div>
      </div>
      {rule === "buy-hold" && (
        <p className="timing-caption">
          Buy-and-hold has no timing signals. Compare its complete portfolio
          with the selected timing strategies above.
        </p>
      )}
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Direction</th>
              <th>Correct / observed</th>
              <th>Win rate</th>
              <th>Net edge vs alternative</th>
              <th>Drawdown already incurred</th>
              <th>Worst after entry</th>
              <th>Best after entry</th>
            </tr>
          </thead>
          <tbody>
            {selectedScores.map((s) => (
              <tr key={s.direction}>
                <td>
                  <span className={`badge ${s.direction.toLowerCase()}`}>
                    {s.direction}
                  </span>
                </td>
                <td>
                  {s.wins} / {s.n}
                </td>
                <td>{pct(s.winRate)}</td>
                <td>{pct(s.meanEdge)}</td>
                <td>{pct(s.meanDrawdownBefore)}</td>
                <td>{pct(s.meanWorstAfter)}</td>
                <td>{pct(s.meanBestAfter)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="timing-caption">
        Unconditional later-period Buy beat cash after costs in{" "}
        <b>{pct(baseline?.buyWinRate)}</b> of {baseline?.n || 0} nonoverlapping
        windows. Compare Buy success with this market-drift baseline.
      </p>
      <p className="timing-caption">
        Excursions and pre-signal drawdown are averages. A Sell can avoid a
        sharp decline yet lose the fixed 3M cash comparison if the market
        rebounds. The portfolio measures its actual re-entry rule. Event scoring
        uses {(report.eventRoundTrip * 10000).toFixed(1)}bp round-trip
        allowance.
      </p>
      <details className="timing-details">
        <summary>Detections in chart window and pending outcomes</summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Detected</th>
                <th>Direction</th>
                <th>Generating quote</th>
                <th>3M outcome</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((e) => {
                const outcome = report.outcomes.find(
                  (o) =>
                    o.rule === e.rule &&
                    o.direction === e.direction &&
                    o.date === e.date &&
                    o.horizon === 63,
                );
                return (
                  <tr key={e.date + e.direction}>
                    <td>
                      <button
                        className="text-button"
                        onClick={() => setDate(e.date)}
                      >
                        {e.date}
                      </button>
                    </td>
                    <td>{e.direction}</td>
                    <td>{e.observationDate}</td>
                    <td>
                      {outcome
                        ? `${pct(outcome.edge)} net edge${outcome.counted ? "" : " · overlapping, excluded from count"}`
                        : "Pending"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
      <div className="timing-downloads">
        {[
          ["daily-features", "Daily features"],
          ["timing-events", "All detections"],
          ["timing-outcomes", "Event outcomes"],
          ["timing-portfolios", "Portfolio results"],
          ["timing-trades", "Actual simulated orders"],
        ].map(([kind, label]) => (
          <a
            className="text-button"
            key={kind}
            href={`/api/export?kind=${kind}`}
          >
            {label} CSV
          </a>
        ))}
      </div>
      <p className="timing-caption">
        Historical data is a latest-vintage reconstruction with modeled
        publication delays. Later-period results are retrospective, not unseen
        prospective evidence. The full strategy and limitations are described on
        the <Link href="/backtesting">backtesting page</Link>.
      </p>
    </section>
  );
}
