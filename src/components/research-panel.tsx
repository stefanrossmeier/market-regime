"use client";
import { useState } from "react";
import { BookOpen, CheckCircle2 } from "lucide-react";
import type { Research } from "@/lib/types";
const rate = (x: number | null) =>
  x == null ? "—" : `${(100 * x).toFixed(1)}%`;
export default function ResearchPanel({ research }: { research: Research }) {
  const [horizon, setHorizon] = useState(63),
    rows = research.evaluation.filter(
      (r) => r.sample === "later" && r.horizon === horizon,
    ),
    qualified = rows.filter((r) => r.qualified),
    baseline = research.baseRates?.find((r) => r.horizon === horizon);
  return (
    <section className="panel research-panel" id="research">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">ESTABLISHED RULES · MEASURED OUTCOMES</div>
          <h2>More often right than wrong?</h2>
          <p>
            Buy and Sell are assessed separately, after a cash comparison and
            trading costs.
          </p>
        </div>
        <BookOpen size={21} />
      </div>
      <div className="research-cards">
        {research.signals.map((s) => (
          <div key={s.id} className="research-card">
            <h3>{s.label}</h3>
            <span className={`badge ${s.stance?.toLowerCase() || "unknown"}`}>
              {s.stance ? `${s.stance} condition` : "Warming up"}
            </span>
            <p>
              {s.cadence} · {s.date || "not yet available"}
            </p>
            <details>
              <summary>Rule and source</summary>
              <p>{s.description}</p>
              <p>{s.adaptation}</p>
              <a href={s.source} target="_blank" rel="noreferrer">
                Read primary research
              </a>
            </details>
          </div>
        ))}
      </div>
      <div className="scorecard-heading">
        <div>
          <h3>Later-period economic scorecard</h3>
          <p>
            2015 onward · nonoverlapping matured events ·{" "}
            {(research.roundTripCost * 10000).toFixed(1)}bp round-trip allowance
          </p>
        </div>
        <div className="range-control" aria-label="Outcome horizon">
          {[
            [21, "1M"],
            [63, "3M"],
            [126, "6M"],
          ].map(([n, label]) => (
            <button
              key={n}
              className={horizon === n ? "active" : ""}
              aria-pressed={horizon === n}
              onClick={() => setHorizon(Number(n))}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Rule</th>
              <th>Direction</th>
              <th>Correct / observed</th>
              <th>Win rate</th>
              <th>Mean net edge</th>
              <th>Earlier win rate</th>
              <th>Selection screen</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const earlier = research.evaluation.find(
                (x) =>
                  x.rule === r.rule &&
                  x.direction === r.direction &&
                  x.horizon === horizon &&
                  x.sample === "earlier",
              );
              return (
                <tr
                  key={r.rule + r.direction}
                  className={r.qualified ? "qualified-row" : ""}
                >
                  <td>{r.label}</td>
                  <td>
                    <span className={`badge ${r.direction.toLowerCase()}`}>
                      {r.direction}
                    </span>
                  </td>
                  <td className="numeric">
                    {r.wins} / {r.n}
                  </td>
                  <td className="numeric">
                    <b>{rate(r.winRate)}</b>
                  </td>
                  <td className="numeric">{rate(r.meanEdge)}</td>
                  <td className="numeric">
                    {rate(earlier?.winRate ?? null)}
                    <small>n={earlier?.n || 0}</small>
                  </td>
                  <td>
                    {r.qualified ? (
                      <span className="passes">
                        <CheckCircle2 size={13} />
                        Clears 50% screen
                      </span>
                    ) : r.n < 10 ? (
                      "Insufficient sample"
                    ) : (
                      "Does not clear screen"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <a
        className="text-button scorecard-download"
        href="/api/export?kind=evaluation"
      >
        Download measured outcomes CSV
      </a>
      <div className="research-notes">
        <p>
          <b>
            {qualified.filter((r) => r.direction === "Buy").length} Buy /{" "}
            {qualified.filter((r) => r.direction === "Sell").length} Sell
          </b>{" "}
          rule-directions clear the screen: win rate &gt;50%, at least 10
          later-period observations and positive mean net edge. All chart
          triggers remain visible; losing events are never removed.
        </p>
        <p>
          Baseline: unconditional Buy beat cash in{" "}
          <b>{rate(baseline?.buyWinRate ?? null)}</b> of {baseline?.n || 0}{" "}
          nonoverlapping later-period windows. A Buy signal exceeding 50% can
          still add less value than the market’s positive drift.
        </p>
        <p>
          Correct Buy = SPY adjusted return beats cash after costs. Correct Sell
          = cash beats SPY after costs. Entry is the first benchmark close
          on/after detection; the horizon starts there. Recent outcomes stay
          pending. These are retrospective measurements, not a current-event
          success probability.
        </p>
        <p>
          Daily and monthly price-trend rules are correlated. The composite
          score is experimental; slow confirmed bands are market context, not an
          exit instruction.
        </p>
      </div>
    </section>
  );
}
