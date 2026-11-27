"use client";
import { useMemo, useState, useEffect } from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceArea,
  ReferenceLine,
  Legend,
} from "recharts";
import type { Dashboard, State } from "@/lib/types";
import { availableDate } from "@/lib/dates";
import { monthlyAt, presetAt, regimeSpans } from "@/lib/regime-view";
import { traceRule, type RuleTrace } from "@/lib/rule-editor";
import type { EditorReport } from "@/lib/editor-store";
import { STRATEGIES } from "@/lib/strategies";
import RuleEditor from "./rule-editor";
const colors: Record<State, string> = {
  Buy: "#13886b",
  Neutral: "#b37b24",
  Sell: "#cf4a55",
};
const number = (n: number | null | undefined) =>
  n == null
    ? "Unavailable"
    : n.toLocaleString("en-GB", { maximumFractionDigits: 4 });
const percent = (n: number | null | undefined) =>
  n == null ? "—" : `${(100 * n).toFixed(2)}%`;
const tick = (n: number) =>
  new Date(n).toLocaleDateString("en-GB", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
function Trace({
  trace,
  labels = {},
  units = {},
}: {
  trace: RuleTrace;
  labels?: Record<string, string>;
  units?: Record<string, string>;
}) {
  let label = trace.label;
  for (const id of Object.keys(labels).sort((a, b) => b.length - a.length))
    label = label.replaceAll(id, labels[id]);
  const operand = (value: number | null | undefined, id?: string) =>
    value != null && id && units[id] === "fraction"
      ? `${percent(value)} (${number(value)} raw)`
      : number(value);
  return (
    <li
      className={`rule-trace ${trace.result == null ? "unknown" : trace.result ? "passed" : "failed"}`}
    >
      <span className="trace-result">
        {trace.result == null ? "UNKNOWN" : trace.result ? "TRUE" : "FALSE"}
      </span>
      <code>{label}</code>
      {!trace.children && (
        <span className="trace-operands">
          {operand(trace.left, trace.feature)} versus{" "}
          {operand(trace.right, trace.rightFeature || trace.feature)}
        </span>
      )}
      {trace.children && (
        <ul>
          {trace.children.map((t, i) => (
            <Trace key={i} trace={t} labels={labels} units={units} />
          ))}
        </ul>
      )}
    </li>
  );
}
export default function RegimeWorkbench({
  data,
  onRefresh,
}: {
  data: Dashboard;
  onRefresh: () => Promise<void>;
}) {
  const [model, setModel] = useState("monthly"),
    [custom, setCustom] = useState<EditorReport | null>(null),
    [date, setDate] = useState(""),
    [range, setRange] = useState("All"),
    [score, setScore] = useState(false),
    [markers, setMarkers] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    const params = new URLSearchParams(window.location.search),
      q = params.get("strategy"),
      id = params.get("recipe");
    if (q && STRATEGIES.some((s) => s.id === q)) setModel(q);
    if (!id) return;
    let live = true;
    setMessage("Loading the saved regime against this snapshot…");
    void fetch("/api/rule-editor", { cache: "no-store" })
      .then(async (r) => {
        const x = await r.json();
        if (!r.ok) throw new Error(x.error);
        const record = x.saved.find(
          (s: { recipe: { id: string } }) => s.recipe.id === id,
        );
        if (!record) throw new Error("Saved regime was not found");
        return fetch("/api/rule-editor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "preview", recipe: record.recipe }),
        });
      })
      .then(async (r) => {
        const x = await r.json();
        if (!r.ok) throw new Error(x.error);
        if (live) {
          setCustom({ ...x, saved: true });
          setModel("custom");
          setMessage("");
        }
      })
      .catch((e) => {
        if (live) setMessage(e.message);
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (custom && custom.sourceRunId !== data.runId) {
      setCustom(null);
      setModel("monthly");
      setMessage(
        "A new data snapshot is available. Reapply your saved definition to calculate it with these observations.",
      );
    }
  }, [data.runId, custom]);
  const selectModel = (id: string, savedId?: string | null) => {
    setModel(id);
    const url = new URL(window.location.href);
    if (id === "monthly" || id === "custom")
      url.searchParams.delete("strategy");
    else url.searchParams.set("strategy", id);
    if (
      id === "custom" &&
      (savedId === null ? false : savedId || custom?.saved)
    )
      url.searchParams.set("recipe", savedId || custom!.recipe.id);
    else url.searchParams.delete("recipe");
    window.history.replaceState(null, "", url);
  };
  const definition = STRATEGIES.find((s) => s.id === model);
  const timeline = useMemo(() => {
    const prices = data.timing?.rows || [];
    if (!prices.length) return [];
    const dates = [
      ...new Set([
        ...prices.map((p) => p.date),
        ...data.rows.map((r) => r.decisionDate),
        data.asOf,
      ]),
    ]
      .filter((d) => d >= prices[0].date && d <= data.asOf)
      .sort();
    let i = 0,
      j = 0;
    return dates.map((date) => {
      while (i + 1 < prices.length && prices[i + 1].date <= date) i++;
      while (
        custom &&
        j + 1 < custom.rows.length &&
        custom.rows[j + 1].date <= date
      )
        j++;
      const p = prices[i],
        m = monthlyAt(data.rows, date),
        e = presetAt(data.timing?.events || [], model, date),
        c = custom?.rows[j];
      let state: State = m?.confirmedState || "Neutral",
        since = m?.confirmedSince || null,
        candidate: State | null = m?.candidateState || null,
        pending = m?.pendingCount || 0,
        reason = "";
      if (model === "custom") {
        state = c?.state || "Neutral";
        since = c?.since || null;
        candidate = c?.candidate || null;
        pending = c?.pending || 0;
        reason = c?.reason || "No rule observation is available yet.";
      } else if (model !== "monthly") {
        state = model === "buy-hold" ? "Buy" : e?.direction || "Neutral";
        since = model === "buy-hold" ? prices[0].date : e?.date || null;
        candidate = since ? state : null;
        pending = 0;
        reason =
          model === "buy-hold"
            ? "Reference allocation remains invested."
            : e
              ? `${e.initial ? "Initial known stance" : "Last qualifying detection"}: ${e.direction} on ${e.date}, from quote ${e.observationDate}. Hold until this strategy's opposing condition triggers.`
              : "No qualifying stance is available by this cutoff.";
      } else
        reason = !m
          ? "No monthly reading is available yet."
          : !since
            ? "Insufficient history or confirmation: no regime has been confirmed yet."
            : `The last confirmed regime is ${state}, confirmed on ${since}. ${m.candidateState === state ? "The available candidate agrees." : m.candidateState ? `The current ${m.candidateState} candidate has not completed confirmation.` : "Current evidence is unavailable; the last confirmation is retained."}`;
      return {
        ...p.features,
        date,
        ts: Date.parse(date),
        price: p.price,
        observationDate: p.observationDate,
        state,
        since,
        candidate,
        pending,
        reason,
        score: m?.score ?? null,
        sma50: p.features.sma50,
        sma200: p.features.sma200,
        monthly: m,
        custom: c && c.date <= date ? c : null,
        signal: e,
      };
    });
  }, [data, model, custom]);
  const selected =
    timeline.filter((r) => r.date <= (date || data.asOf)).at(-1) || timeline[0];
  const chartRows = useMemo(
    () =>
      /^\d{4}$/.test(range)
        ? timeline.filter((r) => r.date.startsWith(range))
        : range === "All"
          ? timeline
          : timeline.filter(
              (r) =>
                r.ts >=
                Date.parse(data.asOf) -
                  Number(range.slice(0, -1)) * 365.25 * 86400000,
            ),
    [timeline, range, data.asOf],
  );
  const bands = useMemo(() => regimeSpans(chartRows), [chartRows]);
  if (!selected)
    return (
      <section className="panel">
        Refresh data to create the daily regime view.
      </section>
    );
  const m = selected.monthly,
    c = selected.custom,
    idx = custom?.rows.findIndex((r) => r.date === c?.date) ?? -1,
    previous = idx > 0 ? custom?.rows[idx - 1].values : {};
  const confirmation = m?.confirmedSince
    ? data.rows.find((r) => r.decisionDate === m.confirmedSince)
    : null;
  const featureLabels = Object.fromEntries(
    custom?.recipe.features.map((f) => [f.id, f.label]) || [],
  );
  const featureUnits = Object.fromEntries(
    custom?.recipe.features.map((f) => [
      f.id,
      ["return", "distance", "relativeReturn"].includes(f.kind)
        ? "fraction"
        : "number",
    ]) || [],
  );
  const title =
    model === "monthly"
      ? "Monthly composite regime"
      : model === "custom"
        ? custom?.recipe.name || "Custom regime"
        : definition?.label || model;
  const portfolios =
    model === "custom"
      ? custom?.portfolios
      : model !== "monthly"
        ? data.turns?.portfolios.filter(
            (p) => p.rule === model || p.rule === "buy-hold",
          )
        : [];
  return (
    <>
      <section id="timing" className="panel regime-panel">
        <span id="regime" />
        <div className="panel-heading">
          <div>
            <div className="eyebrow">ONE MODEL · ONE REGIME TIMELINE</div>
            <h2>Understand the market regime</h2>
            <p>
              Choose the model. Bands and explanations always follow that same
              definition.
            </p>
          </div>
          <a className="button secondary small" href="#rule-editor">
            Build my rules
          </a>
        </div>
        <div className="workbench-controls">
          <label>
            Active regime model
            <select
              aria-label="Active regime model"
              value={model}
              onChange={(e) => selectModel(e.target.value)}
            >
              <option value="monthly">
                Monthly composite · six weighted lenses
              </option>
              {custom && (
                <option value="custom">My rules · {custom.recipe.name}</option>
              )}
              {[...new Set(STRATEGIES.map((s) => s.group))].map((g) => (
                <optgroup key={g} label={g}>
                  {STRATEGIES.filter((s) => s.group === g).map((s) => (
                    <option value={s.id} key={s.id}>
                      {s.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <div className="range-control" aria-label="Regime chart window">
            {["3Y", "5Y", "10Y", "All", "2008", "2020", "2022"].map((v) => (
              <button
                key={v}
                aria-pressed={range === v}
                className={range === v ? "active" : ""}
                onClick={() => setRange(v)}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
        {message && (
          <p role="status" className="notice">
            {message}
          </p>
        )}
        <div className="regime-summary">
          <article>
            <span>REGIME AT SELECTED CUTOFF</span>
            <b
              className={`badge ${selected.since ? selected.state.toLowerCase() : "unknown"}`}
            >
              {selected.since ? selected.state : "Awaiting evidence"}
            </b>
            <p>
              {selected.date} · {title}
            </p>
          </article>
          <article>
            <span>WHY THIS STATE?</span>
            <p>{selected.reason}</p>
            <p>
              {selected.pending
                ? `${selected.pending}/${model === "custom" ? custom?.recipe.confirmation : 2} ${model === "monthly" ? "complete months" : "sessions"} toward a new confirmation.`
                : selected.since
                  ? `Confirmed since ${selected.since}`
                  : "No confirmed state"}
            </p>
          </article>
          <article>
            <span>KNOWN PRICE</span>
            <b>{number(selected.price)}</b>
            <p>
              SPX quote {selected.observationDate}
              <br />
              Chart point / knowledge cutoff {selected.date}
            </p>
          </article>
        </div>
        <div
          className="unified-regime-chart"
          role="img"
          aria-label="S&P 500 and selected market regime on a single chart"
        >
          <ResponsiveContainer width="100%" height={430}>
            <ComposedChart
              data={chartRows}
              margin={{ left: 8, right: 20, top: 15, bottom: 5 }}
              onClick={(s) => {
                if (s.activeLabel)
                  setDate(
                    new Date(Number(s.activeLabel)).toISOString().slice(0, 10),
                  );
              }}
            >
              <CartesianGrid stroke="#e5ebf0" vertical={false} />
              <XAxis
                dataKey="ts"
                type="number"
                domain={["dataMin", "dataMax"]}
                tickFormatter={tick}
                minTickGap={65}
              />
              <YAxis
                yAxisId="price"
                scale="log"
                domain={["auto", "auto"]}
                width={64}
                tickFormatter={(v) =>
                  Number(v).toLocaleString("en-GB", {
                    maximumFractionDigits: 0,
                  })
                }
              />
              {score && model === "monthly" && (
                <YAxis
                  yAxisId="score"
                  orientation="right"
                  domain={[-100, 100]}
                  width={45}
                />
              )}
              <Tooltip
                labelFormatter={(v) =>
                  new Date(Number(v)).toISOString().slice(0, 10)
                }
                formatter={(v, name) => [number(Number(v)), String(name)]}
              />
              {bands.map((b, i) => (
                <ReferenceArea
                  yAxisId="price"
                  key={i}
                  x1={b.start}
                  x2={b.end}
                  fill={colors[b.state]}
                  fillOpacity={0.13}
                  strokeOpacity={0}
                />
              ))}
              <Line
                yAxisId="price"
                dataKey="price"
                name="S&P 500 · known close"
                stroke="#19394c"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
              {definition?.overlays
                .filter((v, i, a) => a.indexOf(v) === i)
                .map((key, i) => (
                  <Line
                    key={key}
                    yAxisId="price"
                    dataKey={key}
                    name={key.toUpperCase()}
                    stroke={["#d18b32", "#647ac4", "#5b9586"][i % 3]}
                    dot={false}
                    isAnimationActive={false}
                  />
                ))}
              {score && model === "monthly" && (
                <Line
                  yAxisId="score"
                  dataKey="score"
                  type="stepAfter"
                  name="Available composite score"
                  stroke="#13886b"
                  strokeWidth={1}
                  dot={false}
                  isAnimationActive={false}
                />
              )}
              <ReferenceLine
                yAxisId="price"
                x={selected.ts}
                stroke="#617688"
                strokeDasharray="3 4"
              />
              {markers &&
                chartRows
                  .filter((r, i, a) => r.since && r.since !== a[i - 1]?.since)
                  .map((r) => (
                    <ReferenceLine
                      key={r.date}
                      yAxisId="price"
                      x={r.ts}
                      stroke={colors[r.state]}
                      strokeDasharray="3 3"
                    />
                  ))}
              <Legend />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="workbench-controls">
          <div className="legend">
            {(["Buy", "Neutral", "Sell"] as State[]).map((s) => (
              <span key={s}>
                <i style={{ background: colors[s] }} />
                {s}
              </span>
            ))}
            <span>
              <i style={{ background: "#e2e7eb" }} />
              Unconfirmed: no band
            </span>
          </div>
          <label>
            <input
              type="checkbox"
              checked={markers}
              onChange={(e) => setMarkers(e.target.checked)}
            />{" "}
            Show confirmation lines
          </label>
          {model === "monthly" && (
            <label>
              <input
                type="checkbox"
                checked={score}
                onChange={(e) => setScore(e.target.checked)}
              />{" "}
              Overlay available score on this chart
            </label>
          )}
        </div>
        <p className="timing-caption">
          Every point uses information available at its displayed cutoff. The
          price quote date may be earlier. Bands start when a state is
          confirmed, and are never shifted back to a peak, trough or month
          label. Selecting a different model replaces the regime definition.
        </p>
        <form
          className="editor-inline inspect-date"
          key={selected.date}
          onSubmit={(e) => {
            e.preventDefault();
            setDate(String(new FormData(e.currentTarget).get("date")));
          }}
        >
          <label>
            Inspect knowledge cutoff
            <input
              type="date"
              name="date"
              aria-label="Inspect regime date"
              defaultValue={selected.date}
              min={timeline[0].date}
              max={data.asOf}
              required
            />
          </label>
          <button className="button secondary small" type="submit">
            Inspect date
          </button>
          <button
            className="text-button"
            type="button"
            onClick={() => setDate("")}
          >
            Latest available
          </button>
        </form>
        <section id="evidence" className="regime-explanation">
          <div className="eyebrow">EXPLANATION AT {selected.date}</div>
          <h3>
            Why {selected.since ? selected.state : "no confirmed regime"}?
          </h3>
          {model === "monthly" ? (
            <>
              <p>
                Score ≥ +35 → Buy; ≤ −35 → Sell; otherwise Neutral. Two
                consecutive completed monthly candidates confirm a regime. The
                latest available {m?.complete ? "completed" : "provisional"}{" "}
                reading is {m?.period || "unavailable"}, known from{" "}
                {m?.decisionDate || "—"}.{" "}
                {m && !m.complete
                  ? "A provisional month cannot confirm a change."
                  : ""}
              </p>
              <p>
                Available score: <b>{number(m?.score)}</b> → candidate{" "}
                <b>{m?.candidateState || "Unavailable"}</b>.{" "}
                {confirmation
                  ? `The retained ${selected.state} state was confirmed on ${confirmation.decisionDate}, at score ${number(confirmation.score)}.`
                  : "No state is confirmed yet."}
              </p>
              {m && (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Lens</th>
                        <th>Vote</th>
                        <th>Weight</th>
                        <th>Score contribution</th>
                        <th>Exact evidence and thresholds</th>
                      </tr>
                    </thead>
                    <tbody>
                      {m.components.map((c) => (
                        <tr key={c.id}>
                          <td>{c.label}</td>
                          <td>{number(c.vote)}</td>
                          <td>{c.weight}</td>
                          <td>{number(c.contribution)}</td>
                          <td>{c.explanation}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="timing-caption">
                Score = 100 × sum(vote × weight) / 7. Missing required evidence
                makes the candidate unavailable; it does not create a neutral
                vote.
              </p>
              {m && (
                <details>
                  <summary>Source dates for this monthly reading</summary>
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Source</th>
                          <th>Observation date</th>
                          <th>Available from (modeled)</th>
                          <th>Value known at decision</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(m.values)
                          .filter(([id]) =>
                            data.registry.some((s) => s.id === id && s.core),
                          )
                          .map(([id, v]) => (
                            <tr key={id}>
                              <td>{id}</td>
                              <td>{v.sourceDate || "—"}</td>
                              <td>
                                {v.sourceDate
                                  ? availableDate(
                                      v.sourceDate,
                                      data.registry.find((s) => s.id === id)
                                        ?.availability || "same-day",
                                    )
                                  : "—"}
                              </td>
                              <td>{number(v.value)}</td>
                              <td>{v.status}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                  <p>
                    Reading cutoff: {m.decisionDate}. Publication availability
                    was enforced before these values entered the reading.
                  </p>
                </details>
              )}
            </>
          ) : model === "custom" && custom && c ? (
            <>
              <p>
                {c.reason} Feature calculation date: {c.date}. Buy/Sell
                allocation: Buy holds SPY; Neutral and Sell hold cash.
              </p>
              <div className="editor-rule-columns">
                <div>
                  <h4>Buy conditions</h4>
                  <ul className="trace-tree">
                    <Trace
                      labels={featureLabels}
                      units={featureUnits}
                      trace={traceRule(custom.recipe.buy, c.values, previous)}
                    />
                  </ul>
                </div>
                <div>
                  <h4>Sell conditions</h4>
                  <ul className="trace-tree">
                    <Trace
                      labels={featureLabels}
                      units={featureUnits}
                      trace={traceRule(custom.recipe.sell, c.values, previous)}
                    />
                  </ul>
                </div>
              </div>
              <details>
                <summary>Source observation and availability dates</summary>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Feature / source</th>
                        <th>Observed</th>
                        <th>Available</th>
                        <th>Inspection cutoff</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(c.sources).map(([id, s]) => (
                        <tr key={id}>
                          <td>{id}</td>
                          <td>{s.observed}</td>
                          <td>{s.available}</td>
                          <td>{selected.date}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
              <p className="timing-caption">
                Definition hash {custom.recipeHash.slice(0, 12)} · source
                snapshot {custom.sourceRunId}. This same definition was applied
                throughout history. Historical results are retrospective
                research.
              </p>
            </>
          ) : (
            <>
              <p>{definition?.rules}</p>
              <p>{selected.reason}</p>
              {model === "ma50-200" && (
                <p>
                  Currently known SMA50: <b>{number(selected.sma50)}</b>;
                  SMA200: <b>{number(selected.sma200)}</b>. A true crossing
                  changes stance; equality retains the previous side.
                </p>
              )}
              <p className="timing-caption">
                Fixed trading presets express Buy/Sell stance; they do not infer
                an additional monthly Neutral state.{" "}
                <a href={`/strategies#${model}`}>Exact strategy rules</a>
              </p>
            </>
          )}
        </section>
        {!!portfolios?.length && (
          <details className="portfolio-comparison">
            <summary>Economic comparison · same dates, after costs</summary>
            <p>
              Custom regimes invest during Buy and hold cash during
              Neutral/Sell. Trades execute at the next available close after
              detection, never at the quote that generated the rule.
            </p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Strategy</th>
                    <th>Period</th>
                    <th>Annualized return</th>
                    <th>Maximum drawdown</th>
                    <th>Orders</th>
                  </tr>
                </thead>
                <tbody>
                  {portfolios.map(
                    (p) =>
                      p && (
                        <tr key={p.rule}>
                          <td>{p.label}</td>
                          <td>
                            {p.start} → {p.end}
                          </td>
                          <td>{percent(p.cagr)}</td>
                          <td>{percent(p.maxDrawdown)}</td>
                          <td>{p.orders}</td>
                        </tr>
                      ),
                  )}
                </tbody>
              </table>
            </div>
            <a href="/backtesting#costs">Execution and cost settings</a>
          </details>
        )}
      </section>
      <RuleEditor
        runId={data.runId}
        appliedRecipe={custom?.recipe}
        onRefresh={onRefresh}
        onApply={(report) => {
          setCustom(report);
          selectModel("custom", report.saved ? report.recipe.id : null);
          setMessage("");
        }}
      />
    </>
  );
}
