"use client";
import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, RefreshCw, Activity } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  REGIMES,
  type RegimeReport,
  type RegimeRow,
  type UpdateStatus,
} from "@/lib/regime-types";
import WarningReview from "@/components/warning-review";
import type { WarningPreview } from "@/lib/warning-research-store";
import { CHART_SIGNALS, type ChartSignals } from "@/lib/chart-signal-types";
import { WARNING_RULES, type WarningEvent } from "@/lib/warning-signals";
import {
  MONTHLY_ZONE_COLOR,
  type MonthlyZonesReport,
} from "@/lib/monthly-zone-types";
import { monthlyZoneSpans, zonesAt } from "@/lib/monthly-zone-view";
import { addDays } from "@/lib/dates";
import { sessionsBetween } from "@/lib/calendar";
const warningLabel = (id: string) =>
  CHART_SIGNALS.find((signal) => signal.id === id)?.label ||
  WARNING_RULES.find((rule) => rule.id === id)?.label ||
  id;
const number = (n: number | undefined, d = 1) =>
  n === undefined
    ? "—"
    : n.toLocaleString("en-US", {
        maximumFractionDigits: d,
        minimumFractionDigits: d,
      });
const displayDate = (s: string) =>
  new Date(s + "T12:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
function ChartTooltip({
  active,
  payload,
  warnings,
  markerRow,
  monthlyZones,
  zoneContact,
}: {
  zoneContact?: {
    date: string;
    price: number;
    kind: string;
    knownFrom: string;
    confirmedSession: string;
  };
  monthlyZones?: MonthlyZonesReport;
  markerRow?: RegimeRow;
  warnings?: WarningEvent[];
  active?: boolean;
  payload?: { payload: RegimeRow }[];
}) {
  const row = markerRow || payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="chart-tooltip">
      <span>{displayDate(row.date)}</span>
      <strong>{row.result?.regimeLabel || "Unclassified"}</strong>
      <p>
        S&P 500 <b>{number(row.sp500 ?? undefined)}</b>
      </p>
      {zoneContact && (
        <small className="zone-tooltip">
          Actual {zoneContact.kind.toLowerCase()} {number(zoneContact.price, 2)}{" "}
          · turn confirmed {displayDate(zoneContact.confirmedSession)} · zone
          known {displayDate(zoneContact.knownFrom)}
          {zoneContact.date < zoneContact.knownFrom
            ? " · historical evidence"
            : ""}
        </small>
      )}
      {warnings
        ?.filter((warning) => warning.date === row.date)
        .map((warning) => (
          <small key={warning.id} className="warning-tooltip">
            {warningLabel(warning.id)} · experimental recovery warning ·
            available after 18:00 New York
          </small>
        ))}
      {monthlyZones &&
        zonesAt(monthlyZones.snapshots, row.date)
          ?.zones.filter(
            (zone) =>
              row.sp500 !== null &&
              row.sp500 >= zone.lower * 0.98 &&
              row.sp500 <= zone.upper * 1.02,
          )
          .map((zone) => (
            <small className="zone-tooltip" key={zone.id}>
              Monthly {number(zone.lower, 0)}–{number(zone.upper, 0)} ·{" "}
              {zone.kind === "HISTORY_HIGH"
                ? "recorded high"
                : `${zone.contacts.length} contacts`}
            </small>
          ))}
      {row.result ? (
        <>
          <p>
            Trend <b>{number(row.result.trend.score)}</b>
          </p>
          <p>
            Volatility score <b>{number(row.result.volatility.score)}</b>
          </p>
          <p>
            VIX / realized{" "}
            <b>
              {number(row.vix ?? undefined)} /{" "}
              {number(row.result.volatility.realizedVolatilityPct)}%
            </b>
          </p>
          <small>
            {row.result.regimeDurationSessions} sessions in this regime
          </small>
        </>
      ) : (
        <small>{row.warnings[0] || "Full feature history unavailable"}</small>
      )}
    </div>
  );
}
export default function Observatory({
  warningPreview = false,
}: {
  warningPreview?: boolean;
}) {
  const [report, setReport] = useState<RegimeReport | null>(null),
    [error, setError] = useState(""),
    [status, setStatus] = useState<UpdateStatus | null>(null),
    [loading, setLoading] = useState(true),
    [refreshing, setRefreshing] = useState(false);
  const [preset, setPreset] = useState("5Y"),
    [start, setStart] = useState(""),
    [end, setEnd] = useState("");
  const [logScale, setLogScale] = useState(false);
  const [research, setResearch] = useState<WarningPreview | null>(null);
  const [researchError, setResearchError] = useState("");
  const [selectedWarning, setSelectedWarning] = useState("quiet-after-bull");
  const [chartSignals, setChartSignals] = useState<ChartSignals | null>(null);
  const [signalError, setSignalError] = useState("");
  const [monthlyZones, setMonthlyZones] = useState<MonthlyZonesReport | null>(
    null,
  );
  const [zoneError, setZoneError] = useState("");
  const [showMonthlyZones, setShowMonthlyZones] = useState(true);
  const [showRetiredZones, setShowRetiredZones] = useState(false);
  useEffect(() => {
    if (warningPreview || !report) return;
    let cancelled = false;
    setMonthlyZones(null);
    fetch("/api/zones", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error);
        if (body.sourceRunId !== report.runId)
          throw new Error("Zone snapshot changed; reload the chart.");
        if (!cancelled) {
          setMonthlyZones(body);
          setZoneError("");
        }
      })
      .catch((error) => {
        if (!cancelled) setZoneError(error.message);
      });
    return () => {
      cancelled = true;
    };
  }, [warningPreview, report?.runId]);
  const [hoveredContact, setHoveredContact] = useState<{
    date: string;
    price: number;
    kind: string;
    knownFrom: string;
    confirmedSession: string;
  } | null>(null);
  const [hoveredWarningDate, setHoveredWarningDate] = useState<string | null>(
    null,
  );
  const [enabledSignals, setEnabledSignals] = useState<string[]>(
    CHART_SIGNALS.map((signal) => signal.id),
  );
  useEffect(() => {
    if (warningPreview || !report) return;
    let cancelled = false;
    setChartSignals(null);
    fetch("/api/signals", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error);
        if (body.sourceRunId !== report.runId)
          throw new Error("Marker snapshot changed; reload the chart.");
        if (!cancelled) {
          setChartSignals(body);
          setSignalError("");
        }
      })
      .catch((error) => {
        if (!cancelled) setSignalError(error.message);
      });
    return () => {
      cancelled = true;
    };
  }, [warningPreview, report?.runId]);
  useEffect(() => {
    if (!warningPreview || !report) return;
    let cancelled = false;
    fetch("/api/warnings", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error);
        if (!cancelled) {
          setResearch(body);
          setResearchError("");
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setResearch(null);
          setResearchError(e.message);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [warningPreview, report?.runId]);
  async function load() {
    try {
      const response = await fetch("/api/dashboard", { cache: "no-store" }),
        body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setReport(body);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    let cancelled = false;
    async function poll() {
      try {
        const response = await fetch("/api/status", { cache: "no-store" }),
          body = await response.json();
        if (cancelled) return;
        setStatus(body.status);
        setRefreshing(body.status?.state === "running");
        if (
          body.status?.state === "success" &&
          body.current?.runId &&
          body.current.runId !== report?.runId
        )
          void load();
      } catch {
        /* The main request reports connection failures. */
      }
    }
    void poll();
    const timer = setInterval(poll, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [report?.runId]);
  const firstClassified =
    report?.rows.find((x) => x.result)?.date || report?.rows[0]?.date || "";
  const lastDate = report?.rows.at(-1)?.date || "";
  const bounds = useMemo(() => {
    if (!lastDate) return { from: "", to: "" };
    if (preset === "Custom")
      return { from: start || firstClassified, to: end || lastDate };
    const years = Number.parseInt(preset),
      d = new Date(lastDate + "T12:00:00Z");
    if (Number.isFinite(years)) d.setUTCFullYear(d.getUTCFullYear() - years);
    return {
      from: preset === "All" ? firstClassified : d.toISOString().slice(0, 10),
      to: lastDate,
    };
  }, [preset, start, end, firstClassified, lastDate]);
  useEffect(() => {
    setHoveredContact(null);
    setHoveredWarningDate(null);
  }, [
    bounds.from,
    bounds.to,
    logScale,
    showMonthlyZones,
    enabledSignals,
    selectedWarning,
  ]);
  const data = useMemo(
    () =>
      report?.rows
        .filter((x) => x.date >= bounds.from && x.date <= bounds.to)
        .map((r, i) => ({ ...r, index: i })) || [],
    [report, bounds],
  );
  const bands = useMemo(() => {
    const out: { from: number; to: number; key: string; color: string }[] = [];
    data.forEach((row, i) => {
      const r = REGIMES.find((x) => x.key === row.result?.regime),
        key = r?.key || "unclassified",
        last = out.at(-1);
      if (last?.key === key) last.to = i + 0.5;
      else
        out.push({
          from: i - 0.5,
          to: i + 0.5,
          key,
          color: r?.color || "#d7dce0",
        });
    });
    return out;
  }, [data]);
  const warningRule = research?.rules.find(
    (rule) => rule.id === selectedWarning,
  );
  const visibleWarnings = useMemo(() => {
    if (!data.length) return [];
    const events = warningPreview
      ? research?.events.filter((event) => event.id === selectedWarning)
      : chartSignals?.events.filter((event) =>
          enabledSignals.includes(event.id),
        );
    const indices = new Map(data.map((row) => [row.date, row]));
    return (events || [])
      .filter((event) => indices.has(event.date))
      .map((event) => ({
        ...event,
        chartIndex: indices.get(event.date)!.index,
      }));
  }, [
    warningPreview,
    research,
    chartSignals,
    selectedWarning,
    enabledSignals,
    data,
  ]);
  const futurePadding =
    !warningPreview && showMonthlyZones && data.length
      ? Math.max(21, Math.min(126, Math.ceil(data.length * 0.08)))
      : 0;
  const domainEnd = data.length - 0.5 + futurePadding;
  const futureDates = useMemo(
    () =>
      data.length && futurePadding
        ? sessionsBetween(
            addDays(data.at(-1)!.date, 1),
            addDays(data.at(-1)!.date, 220),
          ).slice(0, futurePadding)
        : [],
    [data, futurePadding],
  );
  const monthlySnapshot = monthlyZones
    ? zonesAt(monthlyZones.snapshots, bounds.to)
    : null;
  const currentZones = monthlySnapshot?.zones || [];
  const latestQuote = data.at(-1)?.sp500;
  const nearestAbove = latestQuote
    ? currentZones
        .filter((zone) => zone.lower > latestQuote)
        .sort((a, b) => a.lower - b.lower)[0]
    : undefined;
  const nearestBelow = latestQuote
    ? currentZones
        .filter((zone) => zone.upper < latestQuote)
        .sort((a, b) => b.upper - a.upper)[0]
    : undefined;
  const insideZone = latestQuote
    ? currentZones.find(
        (zone) => zone.lower <= latestQuote && zone.upper >= latestQuote,
      )
    : undefined;
  const zoneSpans = useMemo(() => {
    if (!showMonthlyZones || warningPreview || !monthlyZones || !data.length)
      return [];
    const prices = data.flatMap((row) =>
        row.sp500 === null ? [] : [row.sp500],
      ),
      min = Math.min(...prices) * 0.92,
      max = Math.max(...prices) * 1.08;
    const activeIds = new Set(
      zonesAt(monthlyZones.snapshots, bounds.to)?.zones.map(
        (zone) => zone.id,
      ) || [],
    );
    return monthlyZoneSpans(
      monthlyZones.snapshots,
      data.map((row) => row.date),
      showRetiredZones,
    )
      .filter(
        (span) =>
          (showRetiredZones || activeIds.has(span.zone.id)) &&
          span.zone.upper >= min &&
          span.zone.lower <= max,
      )
      .map((span) => ({ ...span, x2: span.label ? domainEnd : span.x2 }));
  }, [
    monthlyZones,
    data,
    showMonthlyZones,
    warningPreview,
    domainEnd,
    bounds.to,
    showRetiredZones,
  ]);
  const displayedZones = currentZones.filter((zone) =>
    zoneSpans.some((span) => span.label && span.zone.id === zone.id),
  );
  const visibleContacts = useMemo(() => {
    const indexByDate = new Map(data.map((row) => [row.date, row.index])),
      shown = new Map(zoneSpans.map((span) => [span.zone.id, span.zone]));
    return [...shown.values()].flatMap((zone) =>
      [
        ...new Map(
          [...zone.contacts, ...(zone.notableExtrema || [])].map((contact) => [
            `${contact.session}:${contact.extremum}`,
            contact,
          ]),
        ).values(),
      ]
        .filter((contact) => indexByDate.has(contact.session))
        .map((contact) => ({
          zone,
          contact,
          index: indexByDate.get(contact.session)!,
          preConfirmation: contact.session < zone.knownFrom,
        })),
    );
  }, [zoneSpans, data]);
  const zoneDomain = ([min, max]: readonly [number, number]): [
    number,
    number,
  ] => [
    Math.min(min, ...zoneSpans.map((span) => span.zone.lower)) * 0.99,
    Math.max(max, ...zoneSpans.map((span) => span.zone.upper)) * 1.01,
  ];
  const inspected = data.at(-1)?.result,
    r = REGIMES.find((x) => x.key === inspected?.regime),
    invalidRange = bounds.from > bounds.to;
  async function refresh() {
    setRefreshing(true);
    try {
      const response = await fetch("/api/update", { method: "POST" }),
        body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setStatus({
        state: "running",
        stage: "Retrieving daily closes",
        startedAt: new Date().toISOString(),
      });
    } catch (e) {
      setError((e as Error).message);
      setRefreshing(false);
    }
  }
  return (
    <main className="observatory">
      <header className="site-header">
        <a className="brand" href="/">
          <span className="brand-mark">
            <Activity size={21} />
          </span>
          <span>
            MARKET REGIME<span className="brand-sub">OBSERVATORY</span>
          </span>
        </a>
        <span className="header-note">A daily view of market conditions</span>
        <button className="refresh" onClick={refresh} disabled={refreshing}>
          <RefreshCw size={15} className={refreshing ? "spin" : ""} />
          {refreshing ? "Updating…" : "Refresh data"}
        </button>
      </header>
      <section className="intro">
        <div className="eyebrow">
          US EQUITIES <span> / </span> DAILY CLOSE
        </div>
        <h1>The market, in context.</h1>
        <p>One index. Six regimes. A clearer view of the environment.</p>
      </section>
      {loading ? (
        <div className="empty">Loading local market history…</div>
      ) : !report ? (
        <div className="empty">
          <h2>No regime snapshot yet</h2>
          <p>{error}</p>
          <p>Refresh data to retrieve daily S&P 500 and VIX closes.</p>
        </div>
      ) : (
        <>
          {(report.status !== "OK" || error || status?.state === "error") && (
            <div className="notice" role="status">
              <strong>
                {report.status === "OK"
                  ? "Refresh notice"
                  : report.status.replaceAll("_", " ")}
              </strong>
              <span>
                {error ||
                  status?.error ||
                  report.warnings.at(-1) ||
                  "A full valid history is required before classification."}
              </span>
            </div>
          )}
          {refreshing && (
            <div className="update-message" role="status">
              {status?.stage || "Updating market data…"} · The current snapshot
              stays available.
            </div>
          )}
          {warningPreview && (
            <WarningReview
              research={research}
              selected={selectedWarning}
              onSelect={setSelectedWarning}
              error={researchError}
            />
          )}
          <section className="chart-card">
            <div className="chart-heading">
              <div>
                <div className="eyebrow">
                  S&P 500 <span> / </span> REGIME HISTORY
                </div>
                <h2>
                  {inspected ? (
                    <>
                      <span
                        className="regime-dot"
                        style={{ background: r?.color }}
                      />
                      {inspected.regimeLabel}
                    </>
                  ) : (
                    "No classification in this span"
                  )}
                </h2>
                <p>
                  {data.length
                    ? `At ${displayDate(data.at(-1)!.date)} · ${inspected ? `${inspected.regimeDurationSessions} trading sessions in this regime` : "Awaiting complete feature history"}`
                    : "Choose a span with available sessions"}
                </p>
              </div>
              <div className="price-summary">
                <span>INDEX CLOSE</span>
                <strong>{number(data.at(-1)?.sp500 ?? undefined, 2)}</strong>
                <small>Price index · USD</small>
              </div>
            </div>
            <div className="range-toolbar">
              <div className="presets" aria-label="Time span">
                {["1Y", "3Y", "5Y", "10Y", "All", "Custom"].map((p) => (
                  <button
                    key={p}
                    className={preset === p ? "active" : ""}
                    aria-pressed={preset === p}
                    onClick={() => {
                      if (p === "Custom") {
                        setStart(bounds.from);
                        setEnd(bounds.to);
                      }
                      setPreset(p);
                    }}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <div className="view-controls">
                <button
                  className="scale-toggle"
                  type="button"
                  role="switch"
                  aria-checked={logScale}
                  aria-label="Log scale"
                  title="Equal vertical distances represent equal percentage changes"
                  onClick={() => setLogScale((enabled) => !enabled)}
                >
                  <span className="switch-track" aria-hidden="true" />
                  Log scale
                </button>
                <div className="date-range">
                  <label>
                    <span>From</span>
                    <input
                      aria-label="Start date"
                      type="date"
                      min={report.rows[0]?.date}
                      max={lastDate}
                      value={bounds.from}
                      onInput={(e) => {
                        setStart(e.currentTarget.value);
                        setEnd(bounds.to);
                        setPreset("Custom");
                      }}
                    />
                  </label>
                  <span className="date-separator">—</span>
                  <label>
                    <span>To</span>
                    <input
                      aria-label="End date"
                      type="date"
                      min={report.rows[0]?.date}
                      max={lastDate}
                      value={bounds.to}
                      onInput={(e) => {
                        setEnd(e.currentTarget.value);
                        setStart(bounds.from);
                        setPreset("Custom");
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
            {!warningPreview && (
              <div
                className="signal-controls"
                aria-label="Experimental recovery warnings"
              >
                <span>Recovery warnings · experimental</span>
                {CHART_SIGNALS.map((signal) => (
                  <button
                    key={signal.id}
                    className="scale-toggle overlay-toggle"
                    type="button"
                    role="switch"
                    aria-label={`Show ${signal.shortLabel}`}
                    aria-checked={enabledSignals.includes(signal.id)}
                    onClick={() =>
                      setEnabledSignals((ids) =>
                        ids.includes(signal.id)
                          ? ids.filter((id) => id !== signal.id)
                          : [...ids, signal.id],
                      )
                    }
                  >
                    <span className="switch-track" aria-hidden="true" />
                    <svg width="25" height="12" aria-hidden="true">
                      <line
                        x1="0"
                        x2="25"
                        y1="6"
                        y2="6"
                        stroke={signal.color}
                        strokeWidth="2"
                        strokeDasharray={signal.dash}
                      />
                    </svg>
                    {signal.shortLabel}
                  </button>
                ))}
                {signalError && (
                  <span role="status">Markers unavailable: {signalError}</span>
                )}
              </div>
            )}
            {!warningPreview && (
              <div className="zone-controls">
                <button
                  className="scale-toggle overlay-toggle"
                  type="button"
                  role="switch"
                  aria-label="Show monthly zones"
                  aria-checked={showMonthlyZones}
                  onClick={() => setShowMonthlyZones((enabled) => !enabled)}
                >
                  <span className="switch-track" aria-hidden="true" />
                  <span className="zone-swatch" />
                  Monthly zones
                </button>
                <span>
                  {zoneError
                    ? `Zones unavailable: ${zoneError}`
                    : !monthlyZones
                      ? "Loading monthly evidence…"
                      : monthlyZones.status !== "OK"
                        ? "Monthly OHLC unavailable"
                        : `Completed months · ${monthlySnapshot?.period || "no complete month in span"} · open to the right`}
                </span>
              </div>
            )}
            <div
              className="chart"
              aria-label={`S&P 500 daily close with six market regime background bands, ${logScale ? "logarithmic" : "linear"} price scale`}
            >
              {invalidRange ? (
                <div className="empty" role="alert">
                  The start date must be on or before the end date.
                </div>
              ) : data.length < 2 ? (
                <div className="empty">
                  Choose a wider time span to view market history.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    key={`${report.runId}:${bounds.from}:${bounds.to}:${logScale}:${showMonthlyZones}:${showRetiredZones}:${enabledSignals.slice().sort().join(",")}:${selectedWarning}`}
                    data={data}
                    margin={{ top: 22, right: 25, bottom: 15, left: 8 }}
                  >
                    <CartesianGrid
                      vertical={false}
                      stroke="#e8ecec"
                      strokeDasharray="3 5"
                    />
                    <XAxis
                      type="number"
                      dataKey="index"
                      domain={[-0.5, domainEnd]}
                      tickCount={7}
                      tickFormatter={(i) => {
                        const index = Math.round(i),
                          date =
                            data[index]?.date ||
                            futureDates[index - data.length];
                        if (!date) return "";
                        const d = new Date(date + "T12:00:00Z");
                        return d.toLocaleDateString(
                          "en-US",
                          data.length > 700
                            ? { year: "numeric" }
                            : { month: "short", year: "2-digit" },
                        );
                      }}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: "#839091" }}
                      minTickGap={45}
                    />
                    <YAxis
                      scale={logScale ? "log" : "linear"}
                      domain={
                        zoneSpans.length
                          ? zoneDomain
                          : logScale
                            ? ([min, max]: readonly [number, number]) => [
                                min * 0.97,
                                max * 1.03,
                              ]
                            : ["auto", "auto"]
                      }
                      orientation="right"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: "#839091" }}
                      tickFormatter={(v) => Number(v).toLocaleString("en-US")}
                      width={58}
                    />
                    {bands.map((b, i) => (
                      <ReferenceArea
                        key={i}
                        x1={b.from}
                        x2={b.to}
                        fill={b.color}
                        fillOpacity={b.key === "VOLATILE_BEAR" ? 0.48 : 0.34}
                        strokeOpacity={0}
                      />
                    ))}
                    {futurePadding > 0 && (
                      <ReferenceArea
                        x1={data.length - 0.5}
                        x2={domainEnd}
                        fill="#f6f7f4"
                        fillOpacity={0.6}
                        strokeOpacity={0}
                        zIndex={200}
                      />
                    )}
                    {zoneSpans.map((span, index) => (
                      <ReferenceArea
                        key={`${span.zone.id}:${index}`}
                        x1={span.x1}
                        x2={span.x2}
                        y1={span.zone.lower}
                        y2={span.zone.upper}
                        ifOverflow="discard"
                        zIndex={350}
                        shape={({ x, y, width, height }) => (
                          <g
                            role={span.label ? "img" : undefined}
                            aria-hidden={!span.label}
                            aria-label={`Monthly ${span.zone.kind === "HISTORY_HIGH" ? "recorded high" : "zone"} ${number(span.zone.lower, 0)} to ${number(span.zone.upper, 0)} known ${span.zone.knownFrom}`}
                          >
                            <title>
                              Monthly {number(span.zone.lower, 0)}–
                              {number(span.zone.upper, 0)} ·{" "}
                              {span.zone.kind === "HISTORY_HIGH"
                                ? "recorded history high"
                                : `${span.zone.contacts.length} contacts; ${span.zone.fromAbove} from above, ${span.zone.fromBelow} from below`}{" "}
                              · known since {span.zone.knownFrom}
                            </title>
                            {(() => {
                              const split =
                                x +
                                width *
                                  Math.max(
                                    0,
                                    Math.min(
                                      1,
                                      (span.knownX - span.x1) /
                                        (span.x2 - span.x1),
                                    ),
                                  );
                              return (
                                <>
                                  <rect
                                    x={x}
                                    y={y}
                                    width={split - x}
                                    height={height}
                                    fill={MONTHLY_ZONE_COLOR}
                                    fillOpacity={0.045}
                                  />
                                  <rect
                                    x={split}
                                    y={y}
                                    width={x + width - split}
                                    height={height}
                                    fill={MONTHLY_ZONE_COLOR}
                                    fillOpacity={0.13}
                                  />
                                  <path
                                    d={`M ${x} ${y} H ${split} M ${x} ${y + height} H ${split}`}
                                    stroke={MONTHLY_ZONE_COLOR}
                                    strokeWidth={1.2}
                                    strokeDasharray="5 3"
                                    fill="none"
                                  />
                                  <path
                                    d={`M ${split} ${y} H ${x + width} M ${split} ${y + height} H ${x + width}`}
                                    stroke={MONTHLY_ZONE_COLOR}
                                    strokeWidth={1.2}
                                    fill="none"
                                  />
                                </>
                              );
                            })()}
                            {span.label && (
                              <text
                                x={x + width - 4}
                                y={y - 4}
                                textAnchor="end"
                                fontSize={10}
                                fontWeight={600}
                                fill={MONTHLY_ZONE_COLOR}
                              >
                                M{" "}
                                {span.zone.kind === "HISTORY_HIGH"
                                  ? "high "
                                  : span.zone.historical
                                    ? "long "
                                    : span.zone.kind === "MAJOR_SWING"
                                      ? "swing "
                                      : ""}
                                {number(span.zone.center, 0)}
                              </text>
                            )}
                          </g>
                        )}
                      />
                    ))}
                    <Tooltip
                      content={
                        <ChartTooltip
                          warnings={visibleWarnings}
                          monthlyZones={
                            showMonthlyZones
                              ? monthlyZones || undefined
                              : undefined
                          }
                          markerRow={data.find(
                            (row) =>
                              row.date ===
                              (hoveredContact?.date || hoveredWarningDate),
                          )}
                          zoneContact={hoveredContact || undefined}
                        />
                      }
                      cursor={{ stroke: "#546364", strokeDasharray: "3 3" }}
                    />
                    <Line
                      type="linear"
                      dataKey="sp500"
                      stroke="#263e43"
                      strokeWidth={1.8}
                      dot={false}
                      isAnimationActive={false}
                      connectNulls={false}
                    />
                    {visibleContacts.map(
                      ({ zone, contact, index, preConfirmation }) => (
                        <ReferenceLine
                          key={`wick:${zone.id}:${contact.session}`}
                          segment={[
                            { x: index, y: contact.close },
                            { x: index, y: contact.price },
                          ]}
                          stroke={MONTHLY_ZONE_COLOR}
                          strokeWidth={1.2}
                          zIndex={510}
                        />
                      ),
                    )}
                    {visibleContacts.map(
                      ({ zone, contact, index, preConfirmation }) => (
                        <ReferenceDot
                          key={`touch:${zone.id}:${contact.session}`}
                          x={index}
                          y={contact.price}
                          zIndex={520}
                          shape={({ cx = 0, cy = 0 }) => (
                            <g
                              role="img"
                              aria-label={`Monthly contact ${contact.session} ${contact.extremum.toLowerCase()} ${number(contact.price, 2)}`}
                              onMouseEnter={() =>
                                setHoveredContact({
                                  date: contact.session,
                                  price: contact.price,
                                  kind: contact.extremum,
                                  knownFrom: zone.knownFrom,
                                  confirmedSession: contact.confirmedSession,
                                })
                              }
                              onMouseLeave={() => setHoveredContact(null)}
                            >
                              <title>
                                {contact.session} · actual daily{" "}
                                {contact.extremum.toLowerCase()}{" "}
                                {number(contact.price, 2)} · close{" "}
                                {number(contact.close, 2)} · zone known{" "}
                                {zone.knownFrom}
                                {preConfirmation
                                  ? " · earlier evidence, not a contemporaneous signal"
                                  : ""}
                              </title>
                              <circle
                                cx={cx}
                                cy={cy}
                                r={7}
                                fill="transparent"
                              />
                              <circle
                                cx={cx}
                                cy={cy}
                                r={3.5}
                                fill={
                                  preConfirmation ? "#fff" : MONTHLY_ZONE_COLOR
                                }
                                stroke={MONTHLY_ZONE_COLOR}
                                strokeWidth={1.8}
                              />
                            </g>
                          )}
                        />
                      ),
                    )}
                    {visibleWarnings.map((warning) => {
                      const style = CHART_SIGNALS.find(
                          (signal) => signal.id === warning.id,
                        ),
                        sameDay =
                          visibleWarnings.filter(
                            (event) => event.date === warning.date,
                          ).length > 1;
                      const color = style?.color || "#a35a00",
                        dash = sameDay ? "6 6" : style?.dash || "6 4";
                      return (
                        <ReferenceLine
                          key={`${warning.id}:${warning.date}`}
                          x={warning.chartIndex}
                          ifOverflow="discard"
                          zIndex={450}
                          shape={({ x1, x2, y1, y2 }) => (
                            <g
                              role="img"
                              aria-label={`${warningLabel(warning.id)} warning ${warning.date}`}
                              onMouseEnter={() =>
                                setHoveredWarningDate(warning.date)
                              }
                              onMouseLeave={() => setHoveredWarningDate(null)}
                            >
                              <title>
                                {warningLabel(warning.id)} · {warning.date} ·
                                experimental · known after 18:00 New York
                              </title>
                              <line
                                x1={x1}
                                x2={x2}
                                y1={y1}
                                y2={y2}
                                stroke="transparent"
                                strokeWidth={8}
                              />
                              <line
                                x1={x1}
                                x2={x2}
                                y1={y1}
                                y2={y2}
                                stroke={color}
                                strokeWidth={2}
                                strokeDasharray={dash}
                                strokeDashoffset={
                                  sameDay && warning.id === "sma50-up" ? 6 : 0
                                }
                              />
                            </g>
                          )}
                        />
                      );
                    })}
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
            {!warningPreview && (
              <p className="warning-chart-note">
                {visibleWarnings.length} warning occurrences in this span ·
                known after the marked session’s close · hover for details ·{" "}
                <a href="/warning-preview">Research and false-alarm rates</a>
              </p>
            )}
            {warningPreview && (
              <p className="warning-chart-note">
                ⚠ {warningRule?.label || "Warning candidate"} ·{" "}
                {visibleWarnings.length} occurrences in this span ·
                experimental, including false alarms
              </p>
            )}
            {!warningPreview && showMonthlyZones && (
              <p className="zone-legend">
                Monthly zones: rings mark actual daily high/low contacts; stems
                join wicks to the close line. Dashed history precedes
                confirmation; the solid band starts when known.
              </p>
            )}
            <div className="legend">
              {REGIMES.map((r) => (
                <span key={r.key}>
                  <i style={{ background: r.color }} />
                  {r.label.replace(" market", "")}
                </span>
              ))}
            </div>
            <div className="chart-caption">
              <span>
                Shaded bands show the dominant regime on each trading session.
              </span>
              <span>
                Hover to inspect daily readings <ArrowUpRight size={12} />
              </span>
            </div>
          </section>
          {!warningPreview &&
            showMonthlyZones &&
            monthlyZones?.status === "OK" && (
              <section
                className="zone-summary"
                aria-label="Monthly price zones"
              >
                <div className="zone-distances">
                  <strong>
                    Monthly map ·{" "}
                    {monthlySnapshot?.period || "not yet available"}
                  </strong>
                  <span>
                    {insideZone &&
                      `Inside ${number(insideZone.lower, 0)}–${number(insideZone.upper, 0)} · `}
                    {latestQuote && nearestBelow
                      ? `Nearest below ${number(nearestBelow.upper, 0)} (${number((nearestBelow.upper / latestQuote - 1) * 100)}%)`
                      : "No confirmed zone below"}
                  </span>
                  <span>
                    {latestQuote && nearestAbove
                      ? `Next above ${number(nearestAbove.lower, 0)} (+${number((nearestAbove.lower / latestQuote - 1) * 100)}%)`
                      : "No confirmed zone above"}
                  </span>
                </div>
                <details>
                  <summary>
                    {displayedZones.length} visible monthly zones · contacts and
                    evidence
                  </summary>
                  <label className="zone-history-toggle">
                    <input
                      type="checkbox"
                      aria-label="Show retired monthly zones"
                      checked={showRetiredZones}
                      onChange={(event) =>
                        setShowRetiredZones(event.currentTarget.checked)
                      }
                    />
                    Include older retired zones in the chart
                  </label>
                  <div className="warning-table-wrap">
                    <table className="warning-table">
                      <thead>
                        <tr>
                          <th>Monthly zone</th>
                          <th>Evidence</th>
                          <th>Above / below</th>
                          <th>Dominance / prominence</th>
                          <th>Known since</th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayedZones.map((zone) => (
                          <tr key={zone.id}>
                            <td>
                              {number(zone.lower, 0)}–{number(zone.upper, 0)}
                            </td>
                            <td>
                              {zone.kind === "HISTORY_HIGH"
                                ? `Recorded high since ${monthlyZones.historyStart?.slice(0, 4)}`
                                : `${zone.historical ? "Historical landmark" : zone.kind === "MAJOR_SWING" ? "Remarkable swing" : "Repeated tests"} · ${zone.contacts.length} contacts${zone.twoSided ? " · both sides" : ""}`}
                            </td>
                            <td>
                              {zone.fromAbove} / {zone.fromBelow}
                              <details className="contact-list">
                                <summary>Contact dates</summary>
                                {zone.contacts.map((contact) => (
                                  <div
                                    key={`${contact.session}:${contact.side}`}
                                  >
                                    {contact.session} ·{" "}
                                    {contact.extremum.toLowerCase()}{" "}
                                    {number(contact.price, 2)}
                                  </div>
                                ))}
                              </details>
                              {!!zone.notableExtrema?.length && (
                                <details className="contact-list">
                                  <summary>Monthly extrema</summary>
                                  {zone.notableExtrema.map((contact) => (
                                    <div
                                      key={`${contact.session}:${contact.extremum}`}
                                    >
                                      {contact.session} ·{" "}
                                      {contact.extremum.toLowerCase()}{" "}
                                      {number(contact.price, 2)}
                                    </div>
                                  ))}
                                </details>
                              )}
                            </td>
                            <td>
                              <strong>
                                {zone.dominance.leftBoundary !==
                                  "MORE_EXTREME" ||
                                zone.dominance.rightBoundary !== "MORE_EXTREME"
                                  ? "≥"
                                  : ""}
                                {zone.dominance.radiusMonths}m observed radius
                              </strong>
                              <div>
                                {zone.dominance.leftMonths}m left /{" "}
                                {zone.dominance.rightMonths}m right
                                {zone.dominance.rightBoundary === "AS_OF"
                                  ? " (open)"
                                  : ""}
                              </div>
                              <div>
                                {zone.dominance.spanStart}–
                                {zone.dominance.spanEnd}
                              </div>
                              <div>
                                {number(zone.reversalProminence * 100)}%
                                excursion ·{" "}
                                {zone.qualificationReasons
                                  .join(" + ")
                                  .toLowerCase()}
                              </div>
                            </td>
                            <td>{displayDate(zone.knownFrom)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p>
                    Monthly anchors use completed months and 2-month pivot
                    confirmation. Contacts are exact daily turning highs/lows,
                    confirmed after 3 sessions, separated by at least 10
                    sessions and a 5-session departure. Current bands have ±1%
                    tolerance; long-term landmarks use ±1.5%. There is no
                    three-year age cutoff. High-dominance historical levels
                    remain eligible across the full downloaded history. Recent
                    major monthly turns can be shown before 3 contacts,
                    explicitly labelled as swing references. An observed
                    dominance radius of at least 6 months is an additional
                    qualifying criterion; strong reversals and the recorded high
                    can qualify independently. The continuous dashed lead-in
                    displays historical evidence; it does not claim the zone was
                    known then. Solid bands start at the known-since date and
                    stay open to the right.
                  </p>
                  {monthlyZones.warnings.map((warning) => (
                    <p key={warning}>{warning}</p>
                  ))}
                </details>
              </section>
            )}
          <section
            className="readings"
            aria-label="Readings at end of selected span"
          >
            <div>
              <span className="eyebrow">DIRECTIONAL TREND</span>
              <strong>
                {number(inspected?.trend.score)}
                <small> / 100</small>
              </strong>
              <p>
                {inspected
                  ? `${inspected.trend.state.toLowerCase()} state · ${inspected.trend.strength.toLowerCase()} instantaneous strength`
                  : "Unavailable"}
              </p>
            </div>
            <div>
              <span className="eyebrow">RELATIVE VOLATILITY</span>
              <strong>
                {number(inspected?.volatility.score)}
                <small> / 100</small>
              </strong>
              <p>
                {inspected
                  ? `${inspected.volatility.state === "HIGH" ? "High" : "Non-high"} state · ${inspected.volatility.instantaneousCategory.toLowerCase()} instantaneous category`
                  : "Unavailable"}
              </p>
            </div>
            <div>
              <span className="eyebrow">ABSOLUTE VOLATILITY</span>
              <strong>
                {number(inspected?.volatility.impliedVolatilityPct)}
                <small> VIX</small>
              </strong>
              <p>
                21-session realized volatility{" "}
                {number(inspected?.volatility.realizedVolatilityPct)}%
              </p>
            </div>
          </section>
          <footer className="data-footer">
            <div>
              <span className="data-dot" />
              Latest classification{" "}
              <b>
                {report.latest
                  ? displayDate(report.latest.asOfSession)
                  : "unavailable"}
              </b>
              <span className="footer-divider">·</span>Yahoo Finance · ^GSPC +
              ^VIX
            </div>
            <div>
              Model {report.modelVersion}{" "}
              <span className="footer-divider">·</span> Updated{" "}
              {new Date(report.calculatedAt).toLocaleString("en-GB", {
                timeZone: "Europe/Berlin",
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}{" "}
              CET/CEST
            </div>
          </footer>
          <p className="model-note">
            Trend blends 21, 63 and 126-session volatility-adjusted momentum.
            Volatility blends realized and implied volatility ranks over 756
            preceding sessions. Five-session EMA and hysteresis keep states
            persistent. Scores describe conditions; they are not probabilities
            or forecasts.
          </p>
          {report.warnings.filter((w) => !w.startsWith("Offline")).length >
            0 && (
            <details className="quality-details">
              <summary>Data quality and provenance</summary>
              {report.warnings.map((w) => (
                <p key={w}>{w}</p>
              ))}
              <p>
                Configuration {report.configHash.slice(0, 16)} · Finalization
                policy: 18:00 America/New_York, including early-close days.
                Historical data is latest-vintage; exact original publication
                timestamps are unavailable.
              </p>
            </details>
          )}
        </>
      )}
    </main>
  );
}
