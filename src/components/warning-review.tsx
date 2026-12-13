"use client";
import type { WarningPreview } from "@/lib/warning-research-store";
const pct = (x: number | null) =>
  x === null ? "—" : `${(x * 100).toFixed(1)}%`;
const pp = (x: number | null) =>
  x === null ? "—" : `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)} pp`;
export default function WarningReview({
  research,
  selected,
  onSelect,
  error,
}: {
  research: WarningPreview | null;
  selected: string;
  onSelect: (id: string) => void;
  error: string;
}) {
  const rule = research?.rules.find((r) => r.id === selected),
    v = rule?.periods.find((p) => p.period === "validation"),
    t = rule?.periods.find((p) => p.period === "test");
  return (
    <section
      className="warning-review"
      aria-label="Experimental warning research"
    >
      <div className="eyebrow">
        EXPERIMENTAL RESEARCH · NO RULE PASSED FULL CHECKS
      </div>
      <h2>Do these warnings add information?</h2>
      <p>
        {research
          ? `${research.candidateCount} fixed candidates tested. ${research.shortlisted.length} met validation criteria; ${research.promising.length} passed the complete later-period checks.`
          : "Loading the recorded experiment…"}{" "}
        The main chart shows the two recovery overlays requested by the user.
      </p>
      {error && <p role="alert">{error}</p>}
      {research && (
        <>
          <label className="warning-choice">
            Preview a candidate
            <select
              aria-label="Warning candidate"
              value={selected}
              onChange={(e) => onSelect(e.currentTarget.value)}
            >
              {research.rules.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                  {r.shortlisted ? " · validation shortlist" : ""}
                </option>
              ))}
            </select>
          </label>
          <p className="warning-context">
            {rule?.direction === "DOWN" ? "Downside caution" : "Recovery watch"}{" "}
            · Vertical warning lines mark every causal occurrence of this rule
            in the selected span, including false alarms. Markers use only data
            through their date and become available after 18:00 New York. They
            are never backdated to a pivot.
          </p>
          {v && t && (
            <div className="warning-table-wrap">
              <table className="warning-table">
                <thead>
                  <tr>
                    <th>Fixed 21-session test</th>
                    <th>Validation 2010–2017</th>
                    <th>Later test 2018–2026</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Directional hits / matured warnings</td>
                    <td>
                      {v.hits} / {v.n} ({pct(v.hitRate)})
                    </td>
                    <td>
                      {t.hits} / {t.n} ({pct(t.hitRate)})
                    </td>
                  </tr>
                  <tr>
                    <td>Matched context baseline</td>
                    <td>{pct(v.matchedBaseline)}</td>
                    <td>{pct(t.matchedBaseline)}</td>
                  </tr>
                  <tr>
                    <td>Lift over matched baseline</td>
                    <td>{pp(v.lift)}</td>
                    <td>{pp(t.lift)}</td>
                  </tr>
                  <tr>
                    <td>Average direction-adjusted return</td>
                    <td>{pct(v.meanSignedReturn)}</td>
                    <td>{pct(t.meanSignedReturn)}</td>
                  </tr>
                  <tr>
                    <td>Warnings followed by sustained target regime</td>
                    <td>
                      {v.turnHits} / {v.n} ({pct(v.turnPrecision)})
                    </td>
                    <td>
                      {t.turnHits} / {t.n} ({pct(t.turnPrecision)})
                    </td>
                  </tr>
                  <tr>
                    <td>False alarms for sustained target regime</td>
                    <td>
                      {v.turnFalseAlarms} / {v.n}
                    </td>
                    <td>
                      {t.turnFalseAlarms} / {t.n}
                    </td>
                  </tr>
                  <tr>
                    <td>Median lead, successful regime warnings only</td>
                    <td>{v.medianLeadSessions ?? "—"} sessions</td>
                    <td>{t.medianLeadSessions ?? "—"} sessions</td>
                  </tr>
                  <tr>
                    <td>Sustained target onsets warned (recall)</td>
                    <td>
                      {v.turnOnsetsWarned} / {v.turnOnsets} ({pct(v.turnRecall)}
                      )
                    </td>
                    <td>
                      {t.turnOnsetsWarned} / {t.turnOnsets} ({pct(t.turnRecall)}
                      )
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
          <p className="warning-context">
            A directional hit means the next session’s close to 21 sessions
            later moved in the predicted direction. A sustained turn means the
            model entered the target direction within 21 sessions and held it
            for 5 sessions. The matched baseline uses the same calendar year and
            current regime. Positive direction-adjusted returns favor the
            predicted direction. These are different outcomes; neither is a
            trading-profit measure.
          </p>
          <details>
            <summary>
              All 21 candidates · later-period results, including rejected rules
            </summary>
            <div className="warning-table-wrap">
              <table className="warning-table">
                <thead>
                  <tr>
                    <th>Candidate</th>
                    <th>n</th>
                    <th>Direction hit</th>
                    <th>Baseline lift</th>
                    <th>Sustained turn</th>
                    <th>Validation shortlist</th>
                  </tr>
                </thead>
                <tbody>
                  {research.rules.map((r) => {
                    const s = r.periods.find((p) => p.period === "test")!;
                    return (
                      <tr key={r.id}>
                        <td>
                          <button
                            className="candidate-link"
                            onClick={() => onSelect(r.id)}
                          >
                            {r.label}
                          </button>
                        </td>
                        <td>{s.n}</td>
                        <td>{pct(s.hitRate)}</td>
                        <td>{pp(s.lift)}</td>
                        <td>{pct(s.turnPrecision)}</td>
                        <td>
                          {r.shortlisted ? "Yes; failed later check" : "No"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>
          <p className="warning-context">
            No rule passed the full numerical qualification checks. MACD
            crossover and SMA50 reclaim are shown on the main chart as
            experimental overlays at the user’s request. Minimum research
            criteria: 20 matured warnings, 60% hits, +8 pp context lift,
            positive mean signed return, and 50% sustained-turn precision in
            both validation and later test; a positive exploratory
            year-bootstrap lift bound is also required. Small samples and 21
            tested rules limit the evidence. Historical quotes are
            latest-vintage; exact original publication timestamps are
            unavailable.
          </p>
          <a className="candidate-link" href="/">
            Return to the regime chart →
          </a>
        </>
      )}
    </section>
  );
}
