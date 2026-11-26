"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { CombinationRow } from "@/lib/combinations";
import type { TurnResearch } from "@/lib/turn-evaluation";
const pct = (v: number | null | undefined) =>
  v == null ? "—" : `${(100 * v).toFixed(1)}%`;
const signed = (v: number | null) =>
  v == null ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(1)}`;
export default function TurningResearch({
  report,
  rule,
  reversal,
  buyDistance,
  onReversal,
  onBuyDistance,
  onChoose,
  from,
  to,
  selectedDate,
  onInspect,
}: {
  report: TurnResearch;
  selectedDate: string;
  onInspect: (date: string) => void;
  rule: string;
  reversal: number;
  buyDistance: number;
  onReversal: (n: number) => void;
  onBuyDistance: (n: number) => void;
  onChoose: (id: string) => void;
  from: string;
  to: string;
}) {
  const [evidence, setEvidence] = useState<CombinationRow | null>(
      report.candidateFeatures.latest,
    ),
    [evidenceOpen, setEvidenceOpen] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/cross-asset?date=${encodeURIComponent(selectedDate)}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((v) => {
        if (!controller.signal.aborted) setEvidence(v?.row ?? null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setEvidence(null);
      });
    return () => controller.abort();
  }, [selectedDate]);
  const [period, setPeriod] = useState("all"),
    [sort, setSort] = useState("name"),
    [direction, setDirection] = useState<"Buy" | "Sell">("Sell");
  const a = report.assessments.find(
      (a) => a.reversal === reversal && a.buyDistance === buyDistance,
    ),
    set = report.targets.find((s) => s.reversal === reversal);
  if (!a || !set) return null;
  const rows = a.scores
    .filter((s) => s.period === period && s.direction === direction)
    .slice()
    .sort((a, b) =>
      sort === "precision"
        ? (b.precision ?? -1) - (a.precision ?? -1)
        : sort === "recall"
          ? (b.recall ?? -1) - (a.recall ?? -1)
          : a.label.localeCompare(b.label),
    );
  const targets = set.targets.filter(
      (t) => t.plotDate >= from && t.plotDate <= to && t.scorable,
    ),
    orders = a.orders.filter(
      (o) => o.rule === rule && o.date >= from && o.date <= to,
    ),
    latest = evidence?.date === selectedDate ? evidence : null;
  const contrasts = (a.contrasts || []).filter(
    (c) => c.period === period && c.direction === direction,
  );
  return (
    <section className="turn-research" id="turn-research">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">RETROSPECTIVE REGIONS · ACTUAL ORDERS</div>
          <h2>Do signals land where they are wanted?</h2>
          <p>
            Reference regions use later observed reversals. Trading rules use
            only available observations and never read those regions.
          </p>
        </div>
        <Link className="text-button" href="/turning-points">
          Read the experiment
        </Link>
      </div>
      <div className="timing-notice">
        A region match is a timing diagnostic, not a profitable-trade claim.
        Compare coverage, trades elsewhere and the complete strategy. Parameters
        and all failures remain visible.
      </div>
      <div className="timing-controls">
        <label>
          Reversal defining a turn
          <select
            aria-label="Reference reversal size"
            value={reversal}
            onChange={(e) => onReversal(Number(e.target.value))}
          >
            {report.protocol.reversals.map((n) => (
              <option key={n} value={n}>
                {pct(n)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Buy price distance
          <select
            aria-label="Buy target price tolerance"
            value={buyDistance}
            onChange={(e) => onBuyDistance(Number(e.target.value))}
          >
            {report.protocol.buyDistances.map((n) => (
              <option key={n} value={n}>
                Within {pct(n)} of trough
              </option>
            ))}
          </select>
        </label>
        <label>
          Period
          <select
            aria-label="Turning-point comparison period"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          >
            {report.periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Direction
          <select
            aria-label="Turning-point direction"
            value={direction}
            onChange={(e) => setDirection(e.target.value as "Buy" | "Sell")}
          >
            <option>Sell</option>
            <option>Buy</option>
          </select>
        </label>
        <label>
          Order rows by
          <select
            aria-label="Turning-point table order"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="name">Strategy name</option>
            <option value="precision">Near-region order fraction</option>
            <option value="recall">Target coverage</option>
          </select>
        </label>
      </div>
      <p className="timing-caption">
        Shared comparison: {report.coverageStart || "unavailable"} to{" "}
        {report.coverageEnd || "unavailable"}. Mature orders through{" "}
        {report.matureOrderThrough || "unavailable"}; complete target assessment
        through {report.matureTargetThrough || "unavailable"}. Recent orders are
        pending. Sell window: −21 to +5 sessions and within 5% of peak. Buy: −3
        to +21 sessions and within {pct(buyDistance)} of trough.
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Strategy</th>
              <th>Near-region orders / mature orders</th>
              <th>Near-region fraction</th>
              <th>Targets caught / eligible</th>
              <th>Target coverage</th>
              <th>Orders elsewhere</th>
              <th>Pending</th>
              <th>Mean timing offset</th>
              <th>Mean price distance</th>
              <th>
                {direction === "Sell"
                  ? "Cash during decline"
                  : "Invested during recovery"}
              </th>
              <th>Full-period CAGR / drawdown</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const p = report.portfolios.find((p) => p.rule === s.rule);
              return (
                <tr
                  key={s.rule}
                  className={rule === s.rule ? "timing-selected" : ""}
                >
                  <td>
                    <button
                      className="text-button"
                      onClick={() => onChoose(s.rule)}
                    >
                      {s.label}
                    </button>
                  </td>
                  <td>
                    {s.hits} / {s.orders}
                  </td>
                  <td>{pct(s.precision)}</td>
                  <td>
                    {s.caught} / {s.targets}
                  </td>
                  <td>{pct(s.recall)}</td>
                  <td>{s.falseAlarms}</td>
                  <td>{s.pending}</td>
                  <td>{signed(s.meanOffset)} sessions</td>
                  <td>{pct(s.meanPriceDistance)}</td>
                  <td>{pct(s.meanMoveCoverage)}</td>
                  <td>
                    {pct(p?.cagr)} / {pct(p?.maxDrawdown)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="timing-caption">
        Negative offset means before the labelled extreme, positive means after.
        Region statistics follow the selected period; the last column always
        shows the full shared portfolio period. Cash/invested coverage averages
        all eligible complete moves, including missed targets. Sorting changes
        the display only.
      </p>
      <details className="timing-details">
        <summary>
          Desired regions in the chart window · selected strategy
        </summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Extreme date</th>
                <th>Wanted direction</th>
                <th>Reference became identifiable</th>
                <th>Actual order</th>
                <th>Session offset</th>
                <th>Price distance</th>
                <th>Position coverage through move</th>
              </tr>
            </thead>
            <tbody>
              {targets.map((t) => {
                const order = a.orders.find(
                    (o) => o.rule === rule && o.targetId === t.id,
                  ),
                  mature =
                    !!report.matureTargetThrough &&
                    t.date <= report.matureTargetThrough &&
                    !!report.coverageStart &&
                    t.date >= report.coverageStart;
                return (
                  <tr key={t.id}>
                    <td>{t.date}</td>
                    <td>{t.direction}</td>
                    <td>{t.confirmedDate}</td>
                    <td>
                      {order?.date ||
                        (mature ? "Missed" : "Outside mature assessment")}
                    </td>
                    <td>{signed(order?.offset ?? null)}</td>
                    <td>{pct(order?.priceDistance)}</td>
                    <td>{pct(order?.moveCoverage)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
      <details className="timing-details">
        <summary>Actual orders in the chart window · selected strategy</summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Detected</th>
                <th>Execution date</th>
                <th>Direction</th>
                <th>Region result</th>
                <th>Reference date</th>
                <th>Offset</th>
                <th>Price distance</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.date + o.direction}>
                  <td>
                    {o.detectionDate ? (
                      <button
                        className="text-button"
                        onClick={() => {
                          onInspect(o.detectionDate!);
                          setEvidenceOpen(true);
                        }}
                      >
                        {o.detectionDate}
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{o.date}</td>
                  <td>{o.direction}</td>
                  <td>
                    {o.pending
                      ? "Pending"
                      : o.targetId
                        ? "Near region"
                        : "Elsewhere"}
                  </td>
                  <td>{o.targetDate || "—"}</td>
                  <td>{signed(o.offset)}</td>
                  <td>{pct(o.priceDistance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <details className="timing-details">
        <summary>
          Which evidence differs inside and outside the desired regions?
        </summary>
        <p>
          These are descriptive frequencies of already-known feature conditions.
          They do not fit thresholds, select a trading rule or feed signal
          generation. Session counts are not independent trades.
        </p>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Condition</th>
                <th>Present near desired regions</th>
                <th>Present elsewhere</th>
                <th>Near / other sessions</th>
              </tr>
            </thead>
            <tbody>
              {contrasts.map((c) => (
                <tr key={c.feature}>
                  <td>{c.label}</td>
                  <td>{pct(c.insideFrequency)}</td>
                  <td>{pct(c.outsideFrequency)}</td>
                  <td>
                    {c.insideN} / {c.outsideN}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      {latest && (
        <details
          className="timing-details"
          open={evidenceOpen}
          onToggle={(e) => setEvidenceOpen(e.currentTarget.open)}
        >
          <summary>Cross-asset observations known on {latest.date}</summary>
          <div className="timing-families">
            {[
              [
                "Gold / SPY · 20 sessions",
                pct(latest.features.gold_relative20),
              ],
              ["IEF · 20 sessions", pct(latest.features.ief_ret20)],
              ["TLT · 20 sessions", pct(latest.features.tlt_ret20)],
              ["Dollar UUP · 20 sessions", pct(latest.features.uup_ret20)],
              [
                "Real yield change · 20 sessions",
                latest.features.real_10y_change20 == null
                  ? "—"
                  : `${latest.features.real_10y_change20.toFixed(2)}pp`,
              ],
            ].map(([label, value]) => (
              <article key={label}>
                <h3>{label}</h3>
                <strong>{value}</strong>
              </article>
            ))}
          </div>
          <p>
            Generating SPX quote: {latest.observationDate}. Inputs below were
            available by the displayed calculation date.
          </p>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Input</th>
                  <th>Source observation date</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(latest.inputDates).map(([id, date]) => (
                  <tr key={id}>
                    <td>{id}</td>
                    <td>{date || "Unavailable"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Features are available:{" "}
            {latest.available
              ? "Yes"
              : "No; missing observations interrupt confirmation"}
            . Full dated features and source dates are available in the CSV.
          </p>
        </details>
      )}
      <div className="timing-downloads">
        {[
          ["turn-targets", "Reference regions"],
          ["turn-scores", "All region scores"],
          ["turn-orders", "All order matches"],
          ["cross-asset-features", "Cross-asset features"],
        ].map(([kind, label]) => (
          <a
            key={kind}
            className="text-button"
            href={`/api/export?kind=${kind}`}
          >
            {label} CSV
          </a>
        ))}
      </div>
    </section>
  );
}
