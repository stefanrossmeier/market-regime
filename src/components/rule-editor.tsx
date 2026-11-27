"use client";
import { useEffect, useState } from "react";
import type {
  FeatureInfo,
  Recipe,
  RuleGroup,
  RuleNode,
  FeatureSpec,
} from "@/lib/rule-editor";
import {
  defaultRecipe,
  freshCondition,
  validateRecipe,
} from "@/lib/rule-editor";
import { deepDipRecipe } from "@/lib/rule-examples";
import type { EditorReport, SavedRecipe } from "@/lib/editor-store";
import type { SeriesDef } from "@/lib/types";
function FeatureOptions({ features }: { features: FeatureInfo[] }) {
  return (
    <>
      {[...new Set(features.map((f) => f.group))].map((group) => (
        <optgroup key={group} label={group}>
          {features
            .filter((f) => f.group === group)
            .map((f) => (
              <option key={f.id} value={f.id}>
                {f.label} · {f.id}
              </option>
            ))}
        </optgroup>
      ))}
    </>
  );
}
function NodeEditor({
  node,
  onChange,
  onRemove,
  features,
  path,
  depth = 0,
}: {
  node: RuleNode;
  onChange: (n: RuleNode) => void;
  onRemove?: () => void;
  features: FeatureInfo[];
  path: string;
  depth?: number;
}) {
  if (node.kind === "group")
    return (
      <fieldset className="rule-group">
        <legend>{path}</legend>
        <div className="editor-inline">
          <label>
            Match
            <select
              aria-label={`${path} group logic`}
              value={node.mode}
              onChange={(e) =>
                onChange({ ...node, mode: e.target.value as "all" | "any" })
              }
            >
              <option value="all">ALL · AND</option>
              <option value="any">ANY · OR</option>
            </select>
          </label>
          {onRemove && (
            <button type="button" className="text-button" onClick={onRemove}>
              Remove group
            </button>
          )}
        </div>
        {node.children.map((n, i) => (
          <NodeEditor
            key={i}
            node={n}
            depth={depth + 1}
            features={features}
            path={`${path}.${i + 1}`}
            onChange={(v) =>
              onChange({
                ...node,
                children: node.children.map((c, j) => (j === i ? v : c)),
              })
            }
            onRemove={
              node.children.length > 1
                ? () =>
                    onChange({
                      ...node,
                      children: node.children.filter((_, j) => j !== i),
                    })
                : undefined
            }
          />
        ))}
        <div className="editor-inline">
          <button
            type="button"
            className="button secondary small"
            disabled={node.children.length >= 20}
            onClick={() =>
              onChange({
                ...node,
                children: [...node.children, freshCondition()],
              })
            }
          >
            + Condition
          </button>
          <button
            type="button"
            className="text-button"
            disabled={depth >= 3 || node.children.length >= 20}
            onClick={() =>
              onChange({
                ...node,
                children: [
                  ...node.children,
                  { kind: "group", mode: "any", children: [freshCondition()] },
                ],
              })
            }
          >
            + AND/OR group
          </button>
        </div>
      </fieldset>
    );
  const unit = features.find((f) => f.id === node.left)?.unit;
  return (
    <div className="rule-condition">
      <label>
        Feature
        <select
          aria-label={`${path} left feature`}
          value={node.left}
          onChange={(e) => onChange({ ...node, left: e.target.value })}
        >
          <FeatureOptions features={features} />
        </select>
      </label>
      <label>
        Comparison
        <select
          aria-label={`${path} comparison`}
          value={node.operator}
          onChange={(e) =>
            onChange({
              ...node,
              operator: e.target.value as typeof node.operator,
            })
          }
        >
          <option value=">">greater than &gt;</option>
          <option value=">=">at least ≥</option>
          <option value="<">less than &lt;</option>
          <option value="<=">at most ≤</option>
          <option value="crossAbove">crosses above ↑</option>
          <option value="crossBelow">crosses below ↓</option>
        </select>
      </label>
      <label>
        Compare with
        <select
          aria-label={`${path} operand type`}
          value={
            "feature" in node.right
              ? node.right.offsetPercent != null
                ? "offset"
                : "feature"
              : node.right.unit === "percent"
                ? "percent"
                : "number"
          }
          onChange={(e) =>
            onChange({
              ...node,
              right:
                e.target.value === "feature"
                  ? { feature: "daily.sma200" }
                  : e.target.value === "offset"
                    ? { feature: "daily.sma200", offsetPercent: -25 }
                    : e.target.value === "percent"
                      ? { value: 0, unit: "percent" }
                      : { value: 0 },
            })
          }
        >
          <option value="feature">Another feature</option>
          <option value="number">Number</option>
          <option value="offset">Feature ± %</option>
          {(unit === "fraction" ||
            ("value" in node.right && node.right.unit === "percent")) && (
            <option value="percent">Percent → decimal</option>
          )}
        </select>
      </label>
      {"feature" in node.right ? (
        <label>
          Reference feature
          <select
            aria-label={`${path} right feature`}
            value={node.right.feature}
            onChange={(e) =>
              onChange({
                ...node,
                right: { ...node.right, feature: e.target.value },
              })
            }
          >
            <FeatureOptions features={features} />
          </select>
        </label>
      ) : (
        <label>
          Threshold
          {node.right.unit === "percent"
            ? " · % (25 = 0.25)"
            : unit === "fraction"
              ? " · 0.02 = 2%"
              : " · raw units"}
          <input
            aria-label={`${path} threshold`}
            type="number"
            step="any"
            value={node.right.value}
            onChange={(e) =>
              onChange({
                ...node,
                right: { ...node.right, value: Number(e.target.value) },
              })
            }
          />
        </label>
      )}
      {"feature" in node.right && node.right.offsetPercent != null && (
        <label>
          Offset · % above / below
          <input
            aria-label={`${path} percent offset`}
            type="number"
            min={-100}
            max={10000}
            step="any"
            value={node.right.offsetPercent}
            onChange={(e) =>
              onChange({
                ...node,
                right: { ...node.right, offsetPercent: Number(e.target.value) },
              })
            }
          />
          <span>
            {node.right.offsetPercent < 0
              ? `${-node.right.offsetPercent}% below`
              : `${node.right.offsetPercent}% above`}{" "}
            reference = {(100 + node.right.offsetPercent).toFixed(2)}% of its
            value
          </span>
        </label>
      )}
      {onRemove && (
        <button
          className="text-button"
          type="button"
          aria-label={`Remove ${path}`}
          onClick={onRemove}
        >
          Remove
        </button>
      )}
    </div>
  );
}
export default function RuleEditor({
  runId,
  appliedRecipe,
  onApply,
  onRefresh,
}: {
  runId: string;
  appliedRecipe?: Recipe;
  onApply: (r: EditorReport) => void;
  onRefresh: () => Promise<void>;
}) {
  const [catalog, setCatalog] = useState<FeatureInfo[]>([]),
    [symbols, setSymbols] = useState<SeriesDef[]>([]),
    [saved, setSaved] = useState<SavedRecipe[]>([]),
    [draft, setDraft] = useState<Recipe>(defaultRecipe),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [json, setJson] = useState("");
  const [feature, setFeature] = useState<FeatureSpec>({
    id: "user.new_feature",
    label: "Gold trend",
    series: "gold",
    kind: "return",
    window: 20,
  });
  useEffect(() => {
    let live = true;
    void fetch("/api/rule-editor", { cache: "no-store" })
      .then(async (r) => {
        const x = await r.json();
        if (!r.ok) throw new Error(x.error);
        if (live) {
          setCatalog(x.catalog);
          setSymbols(x.symbols);
          setSaved(x.saved);
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [runId]);
  useEffect(() => {
    if (appliedRecipe) setDraft(structuredClone(appliedRecipe));
  }, [appliedRecipe]);
  const extra = draft.features.map((f) => ({
    id: f.id,
    label: f.label,
    group: "My features",
    unit: ["return", "distance", "relativeReturn"].includes(f.kind)
      ? "fraction"
      : "number",
  }));
  const features = [...catalog, ...extra];
  const apply = async (save: boolean) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      validateRecipe(
        draft,
        catalog,
        symbols.map((s) => s.id),
      );
      const r = await fetch("/api/rule-editor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: save ? "save" : "preview",
            recipe: draft,
          }),
        }),
        x = await r.json();
      if (!r.ok) throw new Error(x.error);
      onApply(x);
      setMessage(
        save
          ? "Saved locally and applied to the chart. Experiment and source snapshot recorded."
          : "Applied to the chart. Save to keep this definition across reloads.",
      );
      if (save)
        setSaved((s) => [
          ...s.filter((v) => v.recipe.id !== draft.id),
          {
            recipe: structuredClone(draft),
            savedAt: x.generatedAt,
            sourceRunId: x.sourceRunId,
            recipeHash: x.recipeHash,
          },
        ]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const exportJson = () => {
    const a = document.createElement("a"),
      url = URL.createObjectURL(
        new Blob([JSON.stringify({ ...draft, version: 2 }, null, 2)], {
          type: "application/json",
        }),
      );
    a.href = url;
    a.download = draft.id + ".json";
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <section id="rule-editor" className="panel editor-panel">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">YOUR CONDITIONS · YOUR REGIMES</div>
          <h2>Build a market regime</h2>
          <p>
            Combine available features. Apply replaces the chart model; edits
            remain a draft until then.
          </p>
        </div>
        <a className="text-button" href="/editor-guide">
          Editor guide
        </a>
      </div>
      <div className="editor-inline">
        <label>
          Load a saved definition
          <select
            aria-label="Load saved regime"
            defaultValue=""
            onChange={(e) => {
              const r = saved.find((s) => s.recipe.id === e.target.value);
              if (r) {
                setDraft(structuredClone(r.recipe));
                setMessage("Loaded into the editor. Apply to inspect it.");
              }
            }}
          >
            <option value="" disabled>
              Select saved regime…
            </option>
            {saved.map((s) => (
              <option key={s.recipe.id} value={s.recipe.id}>
                {s.recipe.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="text-button"
          onClick={() => {
            setDraft(defaultRecipe());
            setMessage("New 50/200 draft. Apply to inspect it.");
          }}
        >
          New 50/200 draft
        </button>
        <button
          type="button"
          className="text-button"
          onClick={() => {
            setDraft(deepDipRecipe());
            setMessage(
              "Loaded example: Buy at least 25% below SMA200; Sell on a fresh downward crossing of SMA200. Hold between triggers; Buy wins if both match. Apply to inspect it.",
            );
          }}
        >
          Example: 25% below SMA200
        </button>
      </div>
      <div className="editor-inline">
        <label>
          Name
          <input
            aria-label="Regime definition name"
            value={draft.name}
            maxLength={80}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </label>
        <label>
          Save ID
          <input
            aria-label="Regime definition ID"
            value={draft.id}
            onChange={(e) => setDraft({ ...draft, id: e.target.value })}
          />
        </label>
        <label>
          Consecutive sessions
          <input
            aria-label="Regime confirmation sessions"
            type="number"
            min={1}
            max={20}
            value={draft.confirmation}
            onChange={(e) =>
              setDraft({ ...draft, confirmation: Number(e.target.value) })
            }
          />
        </label>
        <label>
          When neither rule matches
          <select
            aria-label="Regime fallback"
            value={draft.otherwise}
            onChange={(e) =>
              setDraft({
                ...draft,
                otherwise: e.target.value as Recipe["otherwise"],
              })
            }
          >
            <option value="Neutral">Neutral</option>
            <option value="hold">Hold previous regime</option>
          </select>
        </label>
        <label>
          If both rules match
          <select
            aria-label="Regime conflict priority"
            value={draft.conflict ?? "Neutral"}
            onChange={(e) =>
              setDraft({
                ...draft,
                conflict: e.target.value as Recipe["conflict"],
              })
            }
          >
            <option value="Neutral">Neutral</option>
            <option value="Buy">Buy takes priority</option>
            <option value="Sell">Sell takes priority</option>
          </select>
        </label>
      </div>
      <div className="editor-rule-columns">
        <NodeEditor
          node={draft.buy}
          path="Buy"
          features={features}
          onChange={(n) => setDraft({ ...draft, buy: n as RuleGroup })}
        />
        <NodeEditor
          node={draft.sell}
          path="Sell"
          features={features}
          onChange={(n) => setDraft({ ...draft, sell: n as RuleGroup })}
        />
      </div>
      <p className="secondary-text">
        Both rules match → {draft.conflict ?? "Neutral"}
        {draft.conflict && draft.conflict !== "Neutral"
          ? " by explicit priority"
          : ""}
        . Undecidable evidence → retain the last confirmed regime and restart
        confirmation. A crossing is a one-session event; use greater/less than
        for sustained confirmation.
      </p>
      <details className="editor-details">
        <summary>Add a trailing feature from symbols</summary>
        <div className="editor-inline">
          <label>
            Feature name
            <input
              aria-label="New feature name"
              value={feature.label}
              onChange={(e) =>
                setFeature({ ...feature, label: e.target.value })
              }
            />
          </label>
          <label>
            Source symbol
            <select
              aria-label="New feature symbol"
              value={feature.series}
              onChange={(e) =>
                setFeature({ ...feature, series: e.target.value })
              }
            >
              {symbols.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.symbol} · {s.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Calculation
            <select
              aria-label="New feature calculation"
              value={feature.kind}
              onChange={(e) =>
                setFeature({
                  ...feature,
                  kind: e.target.value as FeatureSpec["kind"],
                })
              }
            >
              {[
                ["level", "Latest known level"],
                ["sma", "Moving average"],
                ["return", "Return"],
                ["change", "Change in raw units"],
                ["distance", "Distance above moving average"],
                ["ratio", "Ratio of matched quotes"],
                ["spread", "Difference of matched quotes"],
                ["relativeReturn", "Relative return of matched quotes"],
              ].map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          {["ratio", "spread", "relativeReturn"].includes(feature.kind) && (
            <label>
              Second symbol
              <select
                aria-label="New feature second symbol"
                value={feature.other || "sp500"}
                onChange={(e) =>
                  setFeature({ ...feature, other: e.target.value })
                }
              >
                {symbols.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.symbol} · {s.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Observations / intervals
            <input
              aria-label="New feature window"
              type="number"
              min={1}
              max={504}
              value={feature.window}
              onChange={(e) =>
                setFeature({ ...feature, window: Number(e.target.value) })
              }
            />
          </label>
          <button
            type="button"
            className="button secondary"
            disabled={draft.features.length >= 20}
            onClick={() => {
              const f = {
                ...feature,
                id: `user.f_${Date.now().toString(36)}`,
                other: feature.other || "sp500",
              };
              setDraft({ ...draft, features: [...draft.features, f] });
              setMessage(
                `Added ${f.label}. Select it under My features in a condition.`,
              );
            }}
          >
            Add feature
          </button>
        </div>
        <p>
          Windows count actual source observations. Returns use intervals; 20
          means the latest value versus 20 observations earlier. Paired features
          use matching quote dates. Source age limits still apply.
        </p>
        {draft.features.map((f) => (
          <div className="editor-feature" key={f.id}>
            <b>{f.label}</b>
            <code>{f.id}</code>
            <span>
              {f.kind} · {f.series}
              {f.other && ["ratio", "spread", "relativeReturn"].includes(f.kind)
                ? ` / ${f.other}`
                : ""}{" "}
              · {f.window}
            </span>
          </div>
        ))}
      </details>
      <details className="editor-details">
        <summary>Add a market symbol</summary>
        <form
          className="editor-inline"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              b = new FormData(form);
            setError("");
            try {
              const r = await fetch("/api/symbols", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    symbol: b.get("symbol"),
                    label: b.get("label"),
                  }),
                }),
                x = await r.json();
              if (!r.ok) throw new Error(x.error);
              setMessage(
                `Registered ${x.symbol}. Retrieving data; it becomes selectable after a successful refresh.`,
              );
              form.reset();
              await onRefresh();
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          <label>
            Yahoo symbol
            <input
              name="symbol"
              aria-label="Market symbol"
              placeholder="XLK"
              required
              maxLength={24}
            />
          </label>
          <label>
            Display name
            <input
              name="label"
              aria-label="Market symbol name"
              placeholder="Technology sector"
              required
              maxLength={80}
            />
          </label>
          <button type="submit" className="button secondary">
            Add and retrieve
          </button>
        </form>
        <p>
          Optional symbols use adjusted daily closes and next-day availability.
          Existing imported datasets are also in the source list. Availability
          begins with real source history.
        </p>
      </details>
      <details className="editor-details">
        <summary>Import or export a definition</summary>
        <button className="text-button" type="button" onClick={exportJson}>
          Download definition JSON
        </button>
        <label>
          Paste definition JSON
          <textarea
            aria-label="Import regime JSON"
            value={json}
            onChange={(e) => setJson(e.target.value)}
            rows={5}
          />
        </label>
        <button
          className="button secondary small"
          type="button"
          onClick={() => {
            try {
              const parsed = validateRecipe(
                JSON.parse(json),
                catalog,
                symbols.map((s) => s.id),
              );
              setDraft(parsed);
              setMessage("Imported into the editor. Apply to inspect it.");
              setError("");
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          Load JSON into editor
        </button>
      </details>
      <div className="editor-inline editor-actions">
        <button
          className="button primary"
          disabled={busy || !catalog.length}
          onClick={() => void apply(false)}
        >
          {busy ? "Calculating…" : "Apply to chart"}
        </button>
        <button
          className="button secondary"
          disabled={busy || !catalog.length}
          onClick={() => void apply(true)}
        >
          Save and apply
        </button>
      </div>
      {message && (
        <p role="status" className="editor-message">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="notice error">
          {error}
        </p>
      )}
    </section>
  );
}
