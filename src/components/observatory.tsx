"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  RefreshCw,
  Download,
  ChevronDown,
  Clock3,
  Database,
  Info,
  Plus,
  CheckCircle2,
  AlertTriangle,
  BarChart3,
  History,
} from "lucide-react";
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceArea,
  ReferenceLine,
} from "recharts";
import TimingPanel from "./timing-panel";
import ResearchPanel from "./research-panel";
import type { Dashboard, FeatureRow, State, UpdateStatus } from "@/lib/types";
const colors: Record<State, string> = {
  Buy: "#13886b",
  Neutral: "#b37b24",
  Sell: "#cf4a55",
};
const shortMonth = (s: string) =>
  new Date(s.slice(0, 7) + "-02T00:00:00Z").toLocaleDateString("en-GB", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
const longMonth = (s: string) =>
  new Date(s.slice(0, 7) + "-02T00:00:00Z").toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
const dateLabel = (s: string) =>
  new Date(s + "T12:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const fmt = (x: number | null | undefined, d = 1) =>
  x == null
    ? "—"
    : x.toLocaleString("en-GB", {
        maximumFractionDigits: d,
        minimumFractionDigits: d,
      });
const percent = (x: number | null | undefined) =>
  x == null ? "—" : `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}%`;
function Badge({ state, label }: { state: State | null; label?: string }) {
  return (
    <span className={`badge ${state?.toLowerCase() || "unknown"}`}>
      <span />
      {label || state || "Unavailable"}
    </span>
  );
}
function Score({ value }: { value: number | null }) {
  return (
    <div className="score-meter">
      <div className="score-track">
        {value != null && <i style={{ left: `${(value + 100) / 2}%` }} />}
      </div>
      <div className="score-labels">
        <span>Defensive −100</span>
        <span>Constructive +100</span>
      </div>
    </div>
  );
}
export default function Observatory() {
  const [data, setData] = useState<Dashboard | null>(null),
    [selected, setSelected] = useState(""),
    [range, setRange] = useState("All"),
    [windowStart, setWindowStart] = useState(""),
    [windowEnd, setWindowEnd] = useState(""),
    [showWarnings, setShowWarnings] = useState(true),
    [markerRule, setMarkerRule] = useState("sma10m"),
    [logPrice, setLogPrice] = useState(true),
    [comparison, setComparison] = useState(false),
    [error, setError] = useState<string | null>(null),
    [status, setStatus] = useState<UpdateStatus | null>(null),
    [loading, setLoading] = useState(true),
    [history, setHistory] = useState<
      { runId: string; generatedAt: string; asOf: string }[]
    >([]),
    [importMessage, setImportMessage] = useState(""),
    [importing, setImporting] = useState(false);
  const load = useCallback(async () => {
    const r = await fetch("/api/dashboard", { cache: "no-store" });
    if (r.ok) {
      const d = (await r.json()) as Dashboard;
      setData(d);
      setSelected((s) => s || d.rows.at(-1)?.period || "");
    } else {
      setError(
        "No market snapshot yet. Refresh data to build the first report.",
      );
    }
    setLoading(false);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    let previous = "";
    const poll = async () => {
      try {
        const r = await fetch("/api/status", { cache: "no-store" }),
          v = await r.json();
        setStatus(v.status);
        if (v.status?.state === "success" && v.current?.runId !== previous) {
          previous = v.current?.runId;
          setError(null);
          await load();
        }
      } catch {
        setError(
          "The local server is unreachable. Check that the application is running.",
        );
      }
    };
    void poll();
    const timer = setInterval(poll, 2000);
    return () => clearInterval(timer);
  }, [load]);
  const refresh = async () => {
    setError(null);
    try {
      const r = await fetch("/api/update", { method: "POST" });
      const x = await r.json();
      if (!r.ok) throw new Error(x.error);
      setStatus({
        state: "running",
        stage: "Starting data refresh",
        startedAt: new Date().toISOString(),
      });
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const openHistory = async () => {
    const r = await fetch("/api/runs");
    if (r.ok) setHistory(await r.json());
  };
  const upload = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setImporting(true);
    setImportMessage("");
    try {
      const form = new FormData(event.currentTarget),
        r = await fetch("/api/import", { method: "POST", body: form }),
        x = await r.json();
      if (!r.ok) throw new Error(x.error);
      setImportMessage(
        `Imported ${x.rows.toLocaleString()} observations. Refresh data to include ${x.id} in the report.`,
      );
    } catch (e) {
      setImportMessage((e as Error).message);
    } finally {
      setImporting(false);
    }
  };
  const latest = data?.rows.at(-1),
    row = data?.rows.find((r) => r.period === selected) || latest;
  const completed = data?.rows
    .filter((r) => r.complete && r.score != null)
    .at(-1);
  const chartRows = useMemo(() => {
    if (!data) return [];
    const n =
      range === "3Y"
        ? 36
        : range === "5Y"
          ? 60
          : range === "10Y"
            ? 120
            : data.rows.length;
    const slice =
        range === "Custom"
          ? data.rows.filter(
              (r) =>
                (!windowStart || r.period >= windowStart) &&
                (!windowEnd || r.period <= windowEnd),
            )
          : data.rows.slice(-n),
      first = slice.find(
        (r) => r.values.sp500.value != null && r.values.gold.value != null,
      );
    return slice.map((r) => ({
      ...r,
      timestamp: Date.parse(r.date),
      sp500: r.values.sp500.value,
      spxIndexed:
        first && r.values.sp500.value != null
          ? (100 * r.values.sp500.value) / first.values.sp500.value!
          : null,
      goldIndexed:
        first && r.values.gold.value != null
          ? (100 * r.values.gold.value) / first.values.gold.value!
          : null,
    }));
  }, [data, range, windowStart, windowEnd]);
  const bands = useMemo(() => {
    if (!data || !chartRows.length) return [];
    const firstConfirmed = data.rows.find((r) => r.confirmedSince !== null);
    if (!firstConfirmed) return [];
    const start = Math.max(
        chartRows[0].timestamp,
        Date.parse(firstConfirmed.confirmedSince!),
      ),
      end = chartRows.at(-1)!.timestamp;
    if (start > end) return [];
    let state: State = firstConfirmed.confirmedState,
      cursor = start;
    for (const t of data.transitions)
      if (Date.parse(t.date) <= start) state = t.to;
    const spans: { start: number; end: number; state: State }[] = [];
    for (const t of data.transitions) {
      const at = Date.parse(t.date);
      if (at <= start || at > end) continue;
      spans.push({ start: cursor, end: at, state });
      cursor = at;
      state = t.to;
    }
    spans.push({ start: cursor, end, state });
    return spans;
  }, [data, chartRows]);
  const visibleEvents = (
    markerRule === "composite"
      ? (data?.events || []).map((e) => ({
          date: e.date,
          period: e.period,
          label: e.label,
          provisional: e.provisional,
          improving: e.direction === "improving",
          defensive: e.kind === "defensive",
          detail: `${fmt(e.priorScore)} → ${fmt(e.score)}`,
        }))
      : (data?.research?.events || [])
          .filter((e) => e.rule === markerRule)
          .map((e) => ({
            date: e.date,
            period: e.observationDate.slice(0, 7),
            label: `${e.direction} · ${e.label}`,
            provisional: e.provisional,
            improving: e.direction === "Buy",
            defensive: e.direction === "Sell",
            detail: "Price-rule crossing",
          }))
  ).filter(
    (e) =>
      chartRows.length &&
      Date.parse(e.date) >= chartRows[0].timestamp &&
      Date.parse(e.date) <= chartRows.at(-1)!.timestamp,
  );
  const selectChartMonth = (label: unknown) => {
    if (typeof label === "number" && data) {
      const match = data.rows.find((r) => Date.parse(r.date) === label);
      if (match) setSelected(match.period);
    }
  };
  const running = status?.state === "running",
    selectedLatest = row?.period === latest?.period;
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <a
            href="#overview"
            className="brand"
            aria-label="Market Regime Observatory home"
          >
            <span className="brand-icon">
              <BarChart3 size={22} />
            </span>
            <span>
              MARKET REGIME<span className="brand-sub">OBSERVATORY</span>
            </span>
          </a>
          <nav>
            <a href="#overview">Overview</a>
            <a href="#timing">Daily signals</a>
            <a href="/strategies">Strategies</a>
            <a href="/turning-points">Turning points</a>
            <a href="/backtesting">Backtesting</a>
            <a href="#evidence">Evidence</a>
            <a href="#data">Data sources</a>
            <a href="#methodology">Methodology</a>
          </nav>
          <span className="local-label">
            <span />
            LOCAL RESEARCH DESK
          </span>
        </div>
      </header>
      <main id="overview">
        <div className="eyebrow">
          US EQUITIES <span>/</span> DAILY SIGNALS & MONTHLY CONDITIONS
        </div>
        <div className="page-heading">
          <div>
            <h1>See the shift.</h1>
            <p>Read the market through price, momentum and stress.</p>
          </div>
          <div className="heading-actions">
            <a className="button secondary" href="/api/export">
              <Download size={16} />
              Export CSV
            </a>
            <button
              className="button primary"
              onClick={refresh}
              disabled={running}
            >
              <RefreshCw size={16} className={running ? "spin" : ""} />
              {running ? "Updating…" : "Refresh data"}
            </button>
          </div>
        </div>
        <div className="run-strip">
          <span>
            <Clock3 size={14} />
            {data
              ? `As of ${dateLabel(data.asOf)} · Updated ${new Date(data.generatedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`
              : "Awaiting first data refresh"}
          </span>
          <span>
            Past-data rules <span className="separator">·</span> No fitted
            models <span className="separator">·</span> Daily signals & monthly
            context
          </span>
        </div>
        {running && (
          <div className="notice progress" role="status">
            <RefreshCw size={17} className="spin" />
            <span>
              {status?.stage}. The last successful report remains available.
            </span>
          </div>
        )}
        {(error || status?.state === "error") && (
          <div className="notice error" role="alert">
            <AlertTriangle size={18} />
            <span>{error || status?.error}</span>
          </div>
        )}
        {loading && !data && (
          <div className="empty">
            <Activity size={32} />
            <h2>Loading your market observatory</h2>
            <p>Reading the latest completed dataset.</p>
          </div>
        )}
        {!loading && !data && (
          <div className="empty">
            <Database size={40} />
            <h2>Start with real observations.</h2>
            <p>
              Refresh data to retrieve S&P 500, gold, volatility, credit and
              yields.
              <br />
              Your first bronze, silver and gold datasets will be created
              locally.
            </p>
            <button
              className="button primary"
              onClick={refresh}
              disabled={running}
            >
              Build first report
            </button>
          </div>
        )}
        {data && latest && row && (
          <>
            <section
              className="summary-grid"
              aria-label="Current market readings"
            >
              <div className="summary-card state-card">
                <div className="card-label">
                  CONFIRMED CONDITION · SLOW
                  <CheckCircle2 size={16} />
                </div>
                <Badge state={latest.confirmedState} />
                <p>
                  {latest.confirmedSince
                    ? `Confirmed ${dateLabel(latest.confirmedSince)}`
                    : "Initial Neutral baseline; no confirmation yet"}
                </p>
                <div className="card-footer">
                  {completed
                    ? `Latest complete month · ${longMonth(completed.period)}`
                    : "Waiting for enough complete history"}
                </div>
              </div>
              <div className="summary-card">
                <div className="card-label">
                  LATEST READING
                  <Activity size={16} />
                </div>
                <Badge state={latest.candidateState} />
                <p>
                  {latest.warning ||
                    "Evidence aligns with the confirmed regime"}
                </p>
                <div className="card-footer">
                  {latest.complete
                    ? "Complete month"
                    : "Month to date · provisional, cannot confirm"}
                </div>
              </div>
              <div className="summary-card">
                <div className="card-label">
                  EVIDENCE SCORE
                  <BarChart3 size={16} />
                </div>
                <div className="big-number">
                  {latest.score == null
                    ? "—"
                    : `${latest.score > 0 ? "+" : ""}${fmt(latest.score)}`}
                  <span>/ 100</span>
                </div>
                <Score value={latest.score} />
              </div>
              <div className="summary-card">
                <div className="card-label">
                  DATA COVERAGE
                  <Database size={16} />
                </div>
                <div className="big-number">
                  {
                    data.coverage.filter(
                      (s) => s.core && s.latest.status === "fresh",
                    ).length
                  }
                  <span>/ 7 core series</span>
                </div>
                <p>Shared history from {dateLabel(data.commonStart)}</p>
                <div className="card-footer">
                  {data.rows.length} monthly observations ·{" "}
                  {data.registry.length} datasets
                </div>
              </div>
            </section>
            {data.warnings.length > 0 && (
              <div className="notice" role="status">
                <Info size={17} />
                <div>
                  {data.warnings.map((w) => (
                    <p key={w}>{w}</p>
                  ))}
                </div>
              </div>
            )}
            {data.timing && (
              <TimingPanel
                report={data.timing}
                turns={data.turns}
                baseRates={data.research.baseRates}
              />
            )}
            <section className="panel market-panel">
              <div className="panel-heading">
                <div>
                  <div className="eyebrow">THE BIG PICTURE</div>
                  <h2>Price meets market regime</h2>
                  <p>
                    Colored bands show the confirmed state. Select a month to
                    inspect the evidence.
                  </p>
                </div>
                <div className="range-control" aria-label="Chart date range">
                  {["3Y", "5Y", "10Y", "All"].map((v) => (
                    <button
                      key={v}
                      aria-pressed={range === v}
                      onClick={() => {
                        setRange(v);
                        setWindowStart("");
                        setWindowEnd("");
                      }}
                      className={range === v ? "active" : ""}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
              <div className="history-controls">
                <span>
                  <b>
                    {chartRows[0]?.period || "No data"} —{" "}
                    {chartRows.at(-1)?.period || "No data"}
                  </b>{" "}
                  · {chartRows.length} months · Full evidence from{" "}
                  {data.firstScoreDate?.slice(0, 7) || "warming up"}
                </span>
                <form
                  className="custom-window"
                  key={range}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fields = new FormData(e.currentTarget),
                      start = String(fields.get("from") || ""),
                      end = String(fields.get("to") || "");
                    if (start && end && start > end) {
                      setError("Chart start must not be after its end.");
                      return;
                    }
                    setWindowStart(start);
                    setWindowEnd(end);
                    setRange("Custom");
                  }}
                >
                  <label>
                    From
                    <input
                      name="from"
                      aria-label="Chart window start"
                      type="month"
                      min={data.rows[0].period}
                      max={latest.period}
                      defaultValue={windowStart || chartRows[0]?.period || ""}
                      required
                    />
                  </label>
                  <label>
                    To
                    <input
                      name="to"
                      aria-label="Chart window end"
                      type="month"
                      min={data.rows[0].period}
                      max={latest.period}
                      defaultValue={windowEnd || chartRows.at(-1)?.period || ""}
                      required
                    />
                  </label>
                  <button type="submit" className="window-apply">
                    Apply
                  </button>
                </form>
              </div>
              <div className="marker-source">
                <label>
                  Signal lines
                  <select
                    aria-label="Signal line rule"
                    value={markerRule}
                    onChange={(e) => setMarkerRule(e.target.value)}
                  >
                    <option value="sma10m">
                      10-month price trend · researched
                    </option>
                    <option value="sma50d">
                      50-session price trend · researched
                    </option>
                    <option value="sma200d">
                      200-session price trend · researched
                    </option>
                    <option value="momentum12m">
                      12-month excess momentum · adaptation
                    </option>
                    <option value="composite">
                      Composite evidence changes · experimental
                    </option>
                  </select>
                </label>
                <a href="#research">Inspect measured win rates</a>
              </div>
              <div className="warning-controls">
                <label>
                  <input
                    type="checkbox"
                    checked={showWarnings}
                    onChange={(e) => setShowWarnings(e.target.checked)}
                  />
                  Show dated Buy / Sell lines
                </label>
                <span>
                  Green: Buy / improving · Red: Sell / defensive · Dashed:
                  provisional
                </span>
              </div>
              <div className="price-scale">
                <label>
                  <input
                    type="checkbox"
                    checked={logPrice}
                    onChange={(e) => setLogPrice(e.target.checked)}
                  />
                  Log price scale · compare percentage moves across decades
                </label>
              </div>
              <div className="chart-meta">
                <div className="legend">
                  <span>
                    <i className="line-swatch" />
                    S&P 500
                  </span>
                  {(["Buy", "Neutral", "Sell"] as State[]).map((s) => (
                    <span key={s}>
                      <i style={{ background: colors[s], opacity: 0.65 }} />
                      {s}
                    </span>
                  ))}
                </div>
                <span className="secondary-text">
                  Monthly observations · states begin at their decision date
                </span>
              </div>
              <div
                className="price-chart"
                role="img"
                aria-label="S&P 500 monthly price with confirmed Buy Neutral and Sell state bands"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={chartRows}
                    syncId="market"
                    margin={{ top: 10, right: 14, bottom: 0, left: 4 }}
                    onClick={(s) => selectChartMonth(s.activeLabel)}
                  >
                    <CartesianGrid vertical={false} stroke="#e9edf0" />
                    <XAxis
                      dataKey="timestamp"
                      type="number"
                      domain={["dataMin", "dataMax"]}
                      tickFormatter={(v) =>
                        shortMonth(new Date(v).toISOString())
                      }
                      minTickGap={65}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 12, fill: "#7a8796" }}
                    />
                    <YAxis
                      scale={logPrice ? "log" : "linear"}
                      domain={
                        chartRows.length
                          ? [
                              Math.min(
                                ...chartRows.map((r) => r.sp500 || Infinity),
                              ) * 0.9,
                              Math.max(...chartRows.map((r) => r.sp500 || 0)) *
                                1.05,
                            ]
                          : [1, 2]
                      }
                      tickFormatter={(v) => Number(v).toLocaleString()}
                      width={58}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 12, fill: "#7a8796" }}
                    />
                    {bands.map((b, i) => (
                      <ReferenceArea
                        key={i}
                        x1={b.start}
                        x2={b.end}
                        fill={colors[b.state]}
                        fillOpacity={0.085}
                        strokeOpacity={0}
                      />
                    ))}
                    <Tooltip
                      labelFormatter={(v) =>
                        longMonth(new Date(Number(v)).toISOString())
                      }
                      formatter={(v) => [fmt(Number(v), 2), "S&P 500"]}
                      contentStyle={{
                        borderRadius: 10,
                        border: "1px solid #dce2e9",
                        fontSize: 14,
                      }}
                    />
                    <Line
                      dataKey="sp500"
                      stroke="#19394c"
                      strokeWidth={2.3}
                      dot={false}
                      activeDot={{ r: 5 }}
                      isAnimationActive={false}
                      connectNulls={false}
                    />
                    {chartRows.some((r) => r.period === selected) && (
                      <ReferenceLine
                        x={Date.parse(row.date)}
                        stroke="#536b7d"
                        strokeDasharray="3 4"
                      />
                    )}
                    {showWarnings &&
                      visibleEvents.map((e) => (
                        <ReferenceLine
                          key={e.date}
                          x={Date.parse(e.date)}
                          stroke={
                            e.improving
                              ? "#12876b"
                              : e.defensive
                                ? "#bd4055"
                                : "#bf8127"
                          }
                          strokeWidth={e.provisional ? 2.3 : 1.3}
                          strokeOpacity={e.provisional ? 0.95 : 0.55}
                          strokeDasharray={e.provisional ? "5 4" : "2 3"}
                          label={
                            e.provisional
                              ? {
                                  value: "Provisional warning",
                                  position: "insideTopRight",
                                  fill: "#a56d22",
                                  fontSize: 11,
                                }
                              : undefined
                          }
                        />
                      ))}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              <div
                className="score-chart"
                role="img"
                aria-label="Monthly evidence score, with Buy threshold 35 and Sell threshold minus 35"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={chartRows}
                    margin={{ top: 8, right: 14, bottom: 0, left: 4 }}
                    syncId="market"
                    onClick={(s) => selectChartMonth(s.activeLabel)}
                  >
                    <defs>
                      <linearGradient
                        id="scoreFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#348e83"
                          stopOpacity={0.17}
                        />
                        <stop
                          offset="100%"
                          stopColor="#348e83"
                          stopOpacity={0}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="#eef1f4" />
                    <XAxis
                      dataKey="timestamp"
                      type="number"
                      domain={["dataMin", "dataMax"]}
                      hide
                    />
                    <YAxis
                      domain={[-100, 100]}
                      ticks={[-100, 0, 100]}
                      tickLine={false}
                      axisLine={false}
                      width={58}
                      tick={{ fontSize: 12, fill: "#7a8796" }}
                    />
                    <ReferenceLine
                      y={35}
                      stroke="#8ac8b5"
                      strokeDasharray="4 4"
                    />
                    <ReferenceLine
                      y={-35}
                      stroke="#e2a6ac"
                      strokeDasharray="4 4"
                    />
                    <ReferenceLine y={0} stroke="#cbd4dc" />
                    <Tooltip
                      labelFormatter={(v) =>
                        longMonth(new Date(Number(v)).toISOString())
                      }
                      formatter={(v) => [fmt(Number(v)), "Evidence score"]}
                    />
                    <Area
                      dataKey="score"
                      stroke="#348e83"
                      strokeWidth={1.8}
                      fill="url(#scoreFill)"
                      isAnimationActive={false}
                    />
                    {chartRows.some((r) => r.period === selected) && (
                      <ReferenceLine
                        x={Date.parse(row.date)}
                        stroke="#536b7d"
                        strokeDasharray="3 4"
                      />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              <div className="chart-bottom">
                <span>
                  Evidence score <b>−100 to +100</b> · Latest-vintage
                  reconstruction
                </span>
                <span>
                  Buy ≥ +35 <span className="separator">·</span> Sell ≤ −35{" "}
                  <span className="separator">·</span> Two completed months to
                  confirm
                </span>
              </div>
              <button
                className="text-button compare-toggle"
                aria-expanded={comparison}
                onClick={() => setComparison(!comparison)}
              >
                <Plus size={15} /> {comparison ? "Hide" : "Compare"} S&P 500 and
                gold · indexed to 100
                <ChevronDown size={15} />
              </button>
              {comparison && (
                <div className="compare-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={chartRows}
                      margin={{ top: 10, right: 20, bottom: 5, left: 4 }}
                    >
                      <CartesianGrid vertical={false} />
                      <XAxis
                        dataKey="period"
                        tickFormatter={shortMonth}
                        minTickGap={65}
                      />
                      <YAxis width={58} />
                      <Tooltip
                        labelFormatter={(v) => longMonth(String(v))}
                        formatter={(v, name) => [
                          fmt(Number(v)),
                          name === "spxIndexed"
                            ? "S&P 500"
                            : "Gold return index",
                        ]}
                      />
                      <Line
                        dataKey="spxIndexed"
                        stroke="#19394c"
                        dot={false}
                        isAnimationActive={false}
                      />
                      <Line
                        dataKey="goldIndexed"
                        stroke="#bf913c"
                        dot={false}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
            <section className="panel warning-ledger">
              <div className="panel-heading">
                <div>
                  <div className="eyebrow">OBSERVED EVIDENCE CHANGES</div>
                  <h2>Warning moments</h2>
                  <p>
                    Dated when the evidence was available. These are
                    observations, not promises of what follows.
                  </p>
                </div>
                <span className="count-pill">
                  {visibleEvents.length} in view
                </span>
              </div>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Decision date</th>
                      <th>Warning</th>
                      <th>Evidence</th>
                      <th>Reading</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...visibleEvents]
                      .reverse()
                      .slice(0, 8)
                      .map((e) => (
                        <tr key={e.date} onClick={() => setSelected(e.period)}>
                          <td>
                            <button
                              className="text-button"
                              onClick={() => setSelected(e.period)}
                            >
                              {dateLabel(e.date)}
                            </button>
                          </td>
                          <td>{e.label}</td>
                          <td className="numeric">{e.detail}</td>
                          <td>
                            {e.provisional
                              ? "Provisional MTD"
                              : "Completed month"}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                {!visibleEvents.length && (
                  <p className="secondary-text">
                    No downward warning events in this window.
                  </p>
                )}
              </div>
            </section>
            {data.research && <ResearchPanel research={data.research} />}
            <section id="evidence" className="panel evidence-panel">
              <div className="panel-heading">
                <div>
                  <div className="eyebrow">BEHIND THE READING</div>
                  <h2>Six lenses. One transparent view.</h2>
                  <p>
                    Each cell is constructive (+1), mixed (0), defensive (−1),
                    or unavailable.
                  </p>
                </div>
                <div className="legend compact">
                  <span>
                    <i className="heat-positive" />
                    +1
                  </span>
                  <span>
                    <i className="heat-zero" />0
                  </span>
                  <span>
                    <i className="heat-negative" />
                    −1
                  </span>
                  <span>
                    <i className="heat-missing" />—
                  </span>
                </div>
              </div>
              <div className="heat-scroll">
                <div
                  className="heatmap"
                  style={{ minWidth: Math.max(680, chartRows.length * 14) }}
                >
                  {latest.components.map((c) => (
                    <div className="heat-row" key={c.id}>
                      <div className="heat-label">
                        {c.label}
                        <span>×{c.weight}</span>
                      </div>
                      <div className="heat-cells">
                        {chartRows.map((r) => {
                          const v = r.components.find((x) => x.id === c.id)!;
                          return (
                            <button
                              key={r.period}
                              tabIndex={r.period === selected ? 0 : -1}
                              aria-pressed={r.period === selected}
                              className={`heat-cell ${v.vote == null ? "heat-missing" : v.vote > 0 ? "heat-positive" : v.vote < 0 ? "heat-negative" : "heat-zero"} ${r.period === selected ? "selected" : ""}`}
                              title={`${longMonth(r.period)}: ${v.vote ?? "unavailable"}. ${v.explanation}`}
                              aria-label={`${c.label}, ${longMonth(r.period)}, vote ${v.vote ?? "unavailable"}`}
                              onClick={() => setSelected(r.period)}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ))}
                  <div className="heat-axis">
                    <span>{shortMonth(chartRows[0]?.period || data.asOf)}</span>
                    <span>
                      {shortMonth(chartRows.at(-1)?.period || data.asOf)}
                    </span>
                  </div>
                </div>
              </div>
            </section>
            <section className="inspection-grid">
              <div className="panel selected-panel">
                <div className="panel-heading">
                  <div>
                    <div className="eyebrow">INSPECT A MONTH</div>
                    <h2>{longMonth(row.period)}</h2>
                  </div>
                  <label className="month-picker">
                    <span className="sr-only">Select inspection month</span>
                    <select
                      value={row.period}
                      onChange={(e) => setSelected(e.target.value)}
                    >
                      {[...data.rows].reverse().map((r) => (
                        <option key={r.period} value={r.period}>
                          {longMonth(r.period)}
                          {!r.complete ? " · provisional" : ""}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={15} />
                  </label>
                </div>
                <div className="selected-status">
                  <Badge
                    state={row.confirmedSince ? row.confirmedState : null}
                    label={
                      row.confirmedSince
                        ? `${row.confirmedState} confirmed`
                        : "Awaiting confirmation"
                    }
                  />
                  <span>
                    {row.complete
                      ? "Complete month"
                      : "Provisional month to date"}
                    {selectedLatest ? " · latest" : ""}
                  </span>
                </div>
                <p className="decision-date">
                  Decision cutoff {dateLabel(row.decisionDate)} · Candidate{" "}
                  {row.candidateState || "unavailable"} · Score {fmt(row.score)}
                  {row.pendingState
                    ? ` · ${row.pendingCount}/2 complete readings for ${row.pendingState}`
                    : ""}
                </p>
                {row.warning && (
                  <div className="watch-line">
                    <Activity size={16} />
                    {row.warning}
                  </div>
                )}
                <div className="evidence-list">
                  {row.components.map((c) => (
                    <div className="evidence-item" key={c.id}>
                      <span
                        className={`vote ${c.vote == null ? "missing" : c.vote > 0 ? "positive" : c.vote < 0 ? "negative" : "zero"}`}
                      >
                        {c.vote == null ? "—" : c.vote > 0 ? "+1" : c.vote}
                      </span>
                      <div>
                        <h3>
                          {c.label}
                          <span>
                            {c.contribution == null
                              ? "unavailable"
                              : `${c.contribution > 0 ? "+" : ""}${c.contribution} points`}
                          </span>
                        </h3>
                        <p>{c.explanation}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="side-stack">
                <div className="panel metrics-panel">
                  <div className="eyebrow">TRAILING FEATURES</div>
                  <h2>Market under the surface</h2>
                  <dl>
                    {[
                      ["S&P 500 · 1M", percent(row.features.ret_1m)],
                      ["S&P 500 · 12M", percent(row.features.mom_12m)],
                      [
                        "SPX vs gold · 6M",
                        percent(row.features.relative_gold_6m),
                      ],
                      [
                        "Realized volatility · 6M",
                        percent(row.features.realized_vol_6m),
                      ],
                      [
                        "Drawdown · trailing 12M",
                        percent(row.features.drawdown_12m),
                      ],
                      [
                        "10Y − 2Y yield",
                        `${fmt(row.features.term_spread_10y2y, 2)} pp`,
                      ],
                      [
                        "Policy rate − 2Y",
                        `${fmt(row.features.spread_ff_2y, 2)} pp`,
                      ],
                      ["VIX · 24M z-score", fmt(row.features.vix_z_24m, 2)],
                      [
                        "HY spread · 24M z-score",
                        fmt(row.features.hy_oas_z_24m, 2),
                      ],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <div className="panel note-panel">
                  <Info size={20} />
                  <h3>Evidence, with its timing intact.</h3>
                  <p>
                    Monthly confirmations use only earlier observations. Today’s
                    partial month may warn, but cannot confirm. Historical
                    charts reconstruct states from the available data vintage.
                  </p>
                  <p className="secondary-text">
                    A Buy or Sell reading describes conditions; it does not
                    estimate the next return.
                  </p>
                </div>
              </div>
            </section>
            <section className="panel transitions-panel">
              <div className="panel-heading">
                <div>
                  <div className="eyebrow">THE STATE HAS CHANGED</div>
                  <h2>Confirmed transitions</h2>
                  <p>
                    Effective on the second completed monthly decision, never
                    moved back to the first.
                  </p>
                </div>
                <span className="count-pill">
                  {data.transitions.length} transitions
                </span>
              </div>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Decision date</th>
                      <th>From</th>
                      <th>Confirmed state</th>
                      <th>Evidence score</th>
                      <th>Observation month</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...data.transitions]
                      .reverse()
                      .slice(0, 12)
                      .map((t) => (
                        <tr key={t.date}>
                          <td>{dateLabel(t.date)}</td>
                          <td>
                            <Badge state={t.from} />
                          </td>
                          <td>
                            <Badge state={t.to} />
                          </td>
                          <td className="numeric">
                            {t.score > 0 ? "+" : ""}
                            {fmt(t.score)}
                          </td>
                          <td>{longMonth(t.period)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                {!data.transitions.length && (
                  <p>No confirmed transitions in the available history.</p>
                )}
              </div>
            </section>
            <section id="data" className="panel sources-panel">
              <div className="panel-heading">
                <div>
                  <div className="eyebrow">OBSERVATIONS, NOT ASSUMPTIONS</div>
                  <h2>Know what is in the reading.</h2>
                  <p>
                    Values may be carried from an earlier observation; their
                    dates and ages stay visible.
                  </p>
                </div>
                <span className="count-pill">
                  <Database size={14} />
                  {data.registry.length} datasets
                </span>
              </div>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Dataset</th>
                      <th>Latest available value</th>
                      <th>Observation date</th>
                      <th>Age</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.coverage.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <b>{s.label}</b>
                          <small>
                            {s.provider.toUpperCase()} ·{" "}
                            {s.core
                              ? "monthly core evidence"
                              : [
                                    "rsp",
                                    "iwm",
                                    "xly",
                                    "xlp",
                                    "xli",
                                    "xlu",
                                    "vix3m",
                                    "yield_3m",
                                    "spx_total_return",
                                    "ief",
                                    "tlt",
                                    "uup",
                                    "real_10y",
                                  ].includes(s.id)
                                ? "daily timing evidence"
                                : "context only"}
                          </small>
                        </td>
                        <td className="numeric">
                          {fmt(s.latest.value, 2)}
                          {s.unit === "percent"
                            ? "%"
                            : s.unit === "usd"
                              ? " USD"
                              : ""}
                        </td>
                        <td>
                          {s.latest.sourceDate
                            ? dateLabel(s.latest.sourceDate)
                            : "—"}
                        </td>
                        <td>
                          {s.latest.age == null ? "—" : `${s.latest.age}d`}
                        </td>
                        <td>
                          <span className={`source-status ${s.latest.status}`}>
                            {s.latest.status === "fresh"
                              ? "Within age limit"
                              : s.latest.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <details className="import-details">
                <summary>
                  <Plus size={17} />
                  Add a context dataset<span>CSV · date,value</span>
                </summary>
                <form onSubmit={upload} className="import-form">
                  <label>
                    Series ID
                    <input
                      name="seriesId"
                      placeholder="sector_technology"
                      pattern="[a-z][a-z0-9_]{1,47}"
                      required
                    />
                  </label>
                  <label>
                    Display name
                    <input
                      name="label"
                      placeholder="SPX Technology"
                      maxLength={80}
                      required
                    />
                  </label>
                  <label>
                    Unit
                    <select name="unit">
                      <option value="index">Index / price</option>
                      <option value="usd">USD</option>
                      <option value="percent">Percent</option>
                      <option value="number">Other numeric</option>
                    </select>
                  </label>
                  <label>
                    Dataset CSV
                    <input
                      name="file"
                      type="file"
                      accept=".csv,text/csv"
                      required
                    />
                  </label>
                  <button
                    className="button secondary"
                    disabled={importing}
                    type="submit"
                  >
                    {importing ? "Importing…" : "Import dataset"}
                  </button>
                </form>
                <p>
                  Optional datasets add context without changing the core score
                  or shared starting date. Refresh after import.
                </p>
                {importMessage && (
                  <p role="status" className="import-message">
                    {importMessage}
                  </p>
                )}
              </details>
            </section>
            <section id="methodology" className="method-section">
              <div>
                <div className="eyebrow">EXPLAINABLE BY DESIGN</div>
                <h2>
                  Rules you can read.
                  <br />
                  History you can inspect.
                </h2>
                <p>
                  Six votes form a weighted score. Price trend carries twice the
                  weight; every other lens has one vote. A candidate changes the
                  confirmed state only after two consecutive completed months.
                  All rolling windows use available observations.
                </p>
                <a href="/api/export" className="text-button">
                  <Download size={15} />
                  Download the full feature history
                </a>
              </div>
              <div className="method-notes">
                <details>
                  <summary>
                    How are Buy, Neutral and Sell defined?
                    <ChevronDown size={16} />
                  </summary>
                  <p>
                    Buy: score ≥35. Sell: score ≤−35. Neutral: between those
                    thresholds. Trend has weight 2; momentum, equity/gold,
                    volatility, credit and rates each have weight 1. The total
                    weight is 7. These are fixed, explainable hypotheses rather
                    than fitted forecasts.
                  </p>
                </details>
                <details>
                  <summary>
                    What can historical data establish?
                    <ChevronDown size={16} />
                  </summary>
                  <p>
                    {data.vintageNotice} Gold is a return index: historical Bank
                    of England USD fixes through May 2017, then a causally
                    linked GLD continuation. It is not a current bullion quote.
                    Legacy HY history is merged with new FRED data. Shared
                    coverage starts {dateLabel(data.commonStart)}; the first
                    full evidence score is{" "}
                    {data.firstScoreDate
                      ? dateLabel(data.firstScoreDate)
                      : "not yet available"}
                    .
                  </p>
                </details>
                <details
                  onToggle={(e) => {
                    if (e.currentTarget.open) void openHistory();
                  }}
                >
                  <summary>
                    Recorded runs and provenance
                    <History size={16} />
                  </summary>
                  <p>
                    These are actual retained calculations, not reconstructed
                    recording dates. Rule version {data.ruleVersion}; schema{" "}
                    {data.schema}; configuration {data.configHash.slice(0, 12)}.
                  </p>
                  <ul className="run-list">
                    {history.map((h) => (
                      <li key={h.runId}>
                        {new Date(h.generatedAt).toLocaleString("en-GB")} · as
                        of {h.asOf}
                        <small>{h.runId}</small>
                      </li>
                    ))}
                  </ul>
                </details>
              </div>
            </section>
          </>
        )}
        <footer>
          <span className="footer-brand">MARKET REGIME OBSERVATORY</span>
          <span>Observe. Understand. Revisit.</span>
          <span>SPX FIRST · RULES V1</span>
        </footer>
      </main>
    </>
  );
}
