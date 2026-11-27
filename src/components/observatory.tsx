"use client";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  RefreshCw,
  Download,
  Clock3,
  Database,
  Info,
  Plus,
  AlertTriangle,
  BarChart3,
  History,
} from "lucide-react";
import type { Dashboard, UpdateStatus } from "@/lib/types";
import RegimeWorkbench from "./regime-workbench";
const dateLabel = (s: string) =>
  new Date(s + "T12:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
const fmt = (n: number | null | undefined, digits = 2) =>
  n == null
    ? "—"
    : n.toLocaleString("en-GB", { maximumFractionDigits: digits });
export default function Observatory() {
  const [data, setData] = useState<Dashboard | null>(null),
    [error, setError] = useState<string | null>(null),
    [status, setStatus] = useState<UpdateStatus | null>(null),
    [loading, setLoading] = useState(true),
    [history, setHistory] = useState<
      { runId: string; generatedAt: string; asOf: string }[]
    >([]),
    [importMessage, setImportMessage] = useState(""),
    [importing, setImporting] = useState(false);
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/dashboard?view=regime", {
        cache: "no-store",
      });
      if (r.ok) setData(await r.json());
      else
        setError(
          "No market snapshot yet. Refresh data to build the first report.",
        );
    } catch {
      setError("The local server is unreachable.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    let previous = "",
      alive = true;
    const poll = async () => {
      try {
        const r = await fetch("/api/status", { cache: "no-store" }),
          v = await r.json();
        if (!alive) return;
        setStatus(v.status);
        if (v.status?.state === "success" && v.current?.runId !== previous) {
          previous = v.current?.runId;
          setError(null);
          await load();
        }
      } catch {
        if (alive)
          setError(
            "The local server is unreachable. Check that the application is running.",
          );
      }
    };
    void poll();
    const timer = setInterval(poll, 3000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [load]);
  const refresh = async () => {
    setError(null);
    try {
      const r = await fetch("/api/update", { method: "POST" }),
        x = await r.json();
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
      const r = await fetch("/api/import", {
          method: "POST",
          body: new FormData(event.currentTarget),
        }),
        x = await r.json();
      if (!r.ok) throw new Error(x.error);
      setImportMessage(
        `Imported ${x.rows.toLocaleString()} observations. Refresh data to include ${x.id} in the editor.`,
      );
    } catch (e) {
      setImportMessage((e as Error).message);
    } finally {
      setImporting(false);
    }
  };
  const running = status?.state === "running";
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
            <a href="#regime">Market regime</a>
            <a href="#rule-editor">Rule editor</a>
            <a href="#data">Data sources</a>
            <a href="/strategies">Strategies</a>
            <a href="/turning-points">Research</a>
            <a href="/backtesting">Backtesting</a>
          </nav>
          <span className="local-label">
            <span />
            LOCAL RESEARCH DESK
          </span>
        </div>
      </header>
      <main id="overview">
        <div className="eyebrow">
          US EQUITIES <span>/</span> EXPLAINABLE MARKET REGIMES
        </div>
        <div className="page-heading">
          <div>
            <h1>See the shift.</h1>
            <p>
              One regime timeline. Every state explained by the evidence known
              then.
            </p>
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
              ? `Snapshot cutoff ${dateLabel(data.asOf)} · ${data.registry.length} datasets · shared history ${data.commonStart}`
              : "Awaiting first data refresh"}
          </span>
          <span>
            Past-data rules · User-defined conditions · Dated evidence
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
            <h2>Loading the market regime</h2>
          </div>
        )}
        {!loading && !data && (
          <div className="empty">
            <Database size={40} />
            <h2>Start with real observations.</h2>
            <p>
              Refresh data to retrieve market history and build the first
              report.
            </p>
            <button
              className="button primary"
              disabled={running}
              onClick={refresh}
            >
              Build first report
            </button>
          </div>
        )}
        {data && (
          <>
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
            <RegimeWorkbench data={data} onRefresh={refresh} />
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
                                : "selectable in rule editor"}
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
                  One selected model.
                  <br />A reason at every date.
                </h2>
                <p>
                  The default composite confirms six weighted monthly lenses.
                  Daily strategies and your own rules are alternative regime
                  definitions selected on the same chart. Their states are never
                  merged silently.
                </p>
                <a className="text-button" href="/editor-guide">
                  Read the editor and timing guide
                </a>
              </div>
              <div className="method-notes">
                <details>
                  <summary>Historical availability and source vintages</summary>
                  <p>{data.vintageNotice}</p>
                  <p>
                    Monthly readings enter on their decision date. Custom daily
                    rules respect observation availability, source age limits
                    and trailing windows. Unavailable evidence cannot confirm a
                    new regime.
                  </p>
                </details>
                <details
                  onToggle={(e) => {
                    if (e.currentTarget.open) void openHistory();
                  }}
                >
                  <summary>
                    <History size={16} />
                    Recorded snapshots and provenance
                  </summary>
                  <p>
                    Source snapshot {data.runId}; configuration{" "}
                    {data.configHash.slice(0, 12)}.
                  </p>
                  <ul className="run-list">
                    {history.map((h) => (
                      <li key={h.runId}>
                        {h.generatedAt} · cutoff {h.asOf}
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
          <span>SPX FIRST · EXPLICIT RULES</span>
        </footer>
      </main>
    </>
  );
}
