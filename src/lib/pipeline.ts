import fs from "node:fs/promises";
import path from "node:path";
import {
  dataRoot,
  PROJECT_ROOT,
  REGISTRY,
  RULES,
  VINTAGE_NOTICE,
} from "./config";
import { isoDate, validDate } from "./dates";
import {
  fetchText,
  normalize,
  parseCsv,
  parseYahoo,
  sourceUrl,
  mergeObservations,
} from "./sources";
import { buildPanels } from "./silver";
import { calculateFeatures, applyStates } from "./features";
import {
  acquireLock,
  atomicJson,
  jsonFile,
  sha256,
  updateStatus,
  writeCsv,
} from "./storage";
import { listImports } from "./imports";
import type {
  BronzeManifest,
  Dashboard,
  Observation,
  SeriesDef,
  SourceFile,
  UpdateStatus,
} from "./types";
export type PipelineOptions = {
  root?: string;
  asOf?: string;
  offline?: boolean;
  fetcher?: (url: string) => Promise<string>;
};
export async function updatePipeline(options: PipelineOptions = {}) {
  const root = options.root || dataRoot(),
    asOf = options.asOf || isoDate(new Date());
  if (!validDate(asOf) || asOf > isoDate(new Date()) || asOf < "1990-01-01")
    throw new Error("asOf must be a real date from 1990 through today");
  const unlock = await acquireLock(root),
    startedAt = new Date().toISOString(),
    runId =
      startedAt.replace(/[^0-9]/g, "") + "-" + crypto.randomUUID().slice(0, 8);
  const status = (
    stage: string,
    state: UpdateStatus["state"] = "running",
    error?: string,
  ) =>
    updateStatus(
      {
        state,
        stage,
        startedAt,
        runId,
        pid: process.pid,
        ...(state !== "running"
          ? { finishedAt: new Date().toISOString() }
          : {}),
        ...(error ? { error } : {}),
      },
      root,
    );
  const bronze = path.join(root, "bronze", runId),
    silver = path.join(root, "silver", runId),
    gold = path.join(root, "gold", runId);
  try {
    await status("Preparing data sources");
    await fs.mkdir(bronze, { recursive: true });
    const manifest: BronzeManifest = {
      runId,
      asOf,
      retrievedAt: startedAt,
      sources: [],
      warnings: [],
    };
    const checkpoint = () =>
      atomicJson(path.join(bronze, "manifest.json"), manifest);
    let retainedSeed: { text: string; meta: { sha256: string } } | null = null;
    const imports = await listImports(root);
    let registry: SeriesDef[] = [...REGISTRY, ...imports.map((x) => x.series)];
    const observations: Record<string, Observation[]> = {};
    if (options.offline) {
      const pointer = await jsonFile<{ runId: string }>(
        path.join(root, "current.json"),
      );
      const previous = await jsonFile<BronzeManifest>(
        path.join(root, "bronze", pointer.runId, "manifest.json"),
      );
      for (const source of previous.sources) {
        const text = await fs.readFile(
          path.join(root, "bronze", pointer.runId, source.file),
          "utf8",
        );
        if (sha256(text) !== source.sha256)
          throw new Error(`Bronze checksum mismatch: ${source.series.id}`);
        await fs.writeFile(path.join(bronze, source.file), text, {
          flag: "wx",
        });
        manifest.sources.push(source);
      }
      const seedText = await fs.readFile(
        path.join(root, "bronze", pointer.runId, "legacy-hy-oas.csv"),
        "utf8",
      );
      const seedMetadata = await jsonFile<{ sha256: string }>(
        path.join(root, "bronze", pointer.runId, "legacy-seed.json"),
      );
      if (sha256(seedText) !== seedMetadata.sha256)
        throw new Error("Legacy bronze seed checksum mismatch");
      retainedSeed = { text: seedText, meta: seedMetadata };
      manifest.warnings.push(
        "Offline rebuild: source retrieval dates are unchanged.",
      );
      // Preserve core and imported source definitions from this retained bronze run.
      registry = [
        ...new Map(
          [
            ...REGISTRY,
            ...manifest.sources
              .filter((x) => x.series.provider === "import")
              .map((x) => x.series),
          ].map((s) => [s.id, s]),
        ).values(),
      ];
    } else {
      for (const series of REGISTRY) {
        await status(`Downloading ${series.label}`);
        try {
          const url = sourceUrl(series, asOf),
            text = await (options.fetcher || fetchText)(url),
            retrievedAt = new Date().toISOString(),
            file = series.id + (series.provider === "yahoo" ? ".json" : ".csv");
          await fs.writeFile(path.join(bronze, file), text, { flag: "wx" });
          const source: SourceFile = {
            series,
            file,
            url,
            provider: series.provider,
            retrievedAt,
            sha256: sha256(text),
            bytes: Buffer.byteLength(text),
          };
          manifest.sources.push(source);
          await checkpoint();
          // Validate each payload before proceeding; malformed raw responses are still retained.
          if (series.provider === "yahoo") parseYahoo(text);
          else parseCsv(text);
        } catch (error) {
          if (series.core)
            throw new Error(`${series.label}: ${(error as Error).message}`);
          manifest.warnings.push(
            `${series.label} unavailable: ${(error as Error).message}`,
          );
        }
      }
      for (const imported of imports) {
        const text = await fs.readFile(
            path.join(root, "imports", imported.file),
            "utf8",
          ),
          file = imported.file;
        if (sha256(text) !== imported.sha256)
          throw new Error(
            `Imported CSV checksum mismatch: ${imported.series.id}`,
          );
        await fs.writeFile(path.join(bronze, file), text, { flag: "wx" });
        manifest.sources.push({
          series: imported.series,
          file,
          url: "local-import",
          provider: "import",
          retrievedAt: imported.importedAt,
          sha256: imported.sha256,
          bytes: Buffer.byteLength(text),
        });
      }
    }
    await checkpoint();
    await status("Normalizing silver observations");
    for (const source of manifest.sources) {
      const text = await fs.readFile(path.join(bronze, source.file), "utf8");
      if (sha256(text) !== source.sha256)
        throw new Error(`Bronze checksum mismatch: ${source.series.id}`);
      let parsed;
      try {
        parsed =
          source.series.provider === "yahoo"
            ? parseYahoo(text)
            : parseCsv(text);
      } catch (error) {
        if (source.series.core) throw error;
        manifest.warnings.push(
          `Skipped invalid optional source ${source.series.id}`,
        );
        continue;
      }
      observations[source.series.id] = normalize(
        parsed,
        source.series,
        asOf,
        source.retrievedAt,
        source.provider,
      );
    }
    const seedPath = path.join(PROJECT_ROOT, "reference", "legacy-hy-oas.csv");
    const seed = retainedSeed?.text || (await fs.readFile(seedPath, "utf8"));
    const hy = REGISTRY.find((s) => s.id === "hy_oas")!;
    observations.hy_oas = mergeObservations(
      normalize(
        parseCsv(seed),
        hy,
        asOf,
        "unknown (legacy archive)",
        "legacy-archive",
      ),
      observations.hy_oas || [],
    );
    // Retain the historical seed itself in each bronze run as an auditable immutable input.
    await fs.writeFile(path.join(bronze, "legacy-hy-oas.csv"), seed, {
      flag: "wx",
    });
    const seedMeta = {
      file: "legacy-hy-oas.csv",
      sha256: sha256(seed),
      origin: "archived prototype; retrieval timestamp unknown",
      overlap: "fresh-provider-wins",
    };
    await atomicJson(path.join(bronze, "legacy-seed.json"), seedMeta);
    // Preserve the first time this installation saw an unchanged value across refreshes.
    try {
      const previousPointer = await jsonFile<{ runId: string }>(
        path.join(root, "current.json"),
      );
      const previous = await jsonFile<Record<string, Observation[]>>(
        path.join(root, "silver", previousPointer.runId, "observations.json"),
      );
      for (const [id, values] of Object.entries(observations)) {
        const seen = new Map((previous[id] || []).map((x) => [x.date, x]));
        for (const value of values) {
          const old = seen.get(value.date);
          if (old && old.value === value.value && old.source === value.source)
            value.firstSeenAt = old.firstSeenAt;
        }
      }
    } catch {
      /* First successful run has no preceding silver snapshot. */
    }
    for (const core of REGISTRY.filter((x) => x.core))
      if (!observations[core.id]?.length)
        throw new Error(`No usable observations for ${core.id}`);
    const panels = buildPanels(observations, registry, asOf);
    await fs.mkdir(silver, { recursive: true });
    await atomicJson(path.join(silver, "observations.json"), observations);
    await writeCsv(
      path.join(silver, "observations.csv"),
      Object.values(observations).flat(),
    );
    await writeCsv(
      path.join(silver, "daily.csv"),
      panels.daily.map((r) => ({
        date: r.date,
        ...Object.fromEntries(
          Object.entries(r.values).flatMap(([id, p]) => [
            [id, p.value],
            [id + "_date", p.sourceDate],
            [id + "_age", p.age],
            [id + "_status", p.status],
          ]),
        ),
      })),
    );
    await atomicJson(path.join(silver, "monthly.json"), panels.monthly);
    await writeCsv(
      path.join(silver, "monthly.csv"),
      panels.monthly.map((r) => ({
        date: r.date,
        period: r.period,
        decisionDate: r.decisionDate,
        complete: r.complete,
        ...Object.fromEntries(
          Object.entries(r.values).flatMap(([id, p]) => [
            [id, p.value],
            [id + "_date", p.sourceDate],
          ]),
        ),
      })),
    );
    await status("Calculating causal features and confirmed states");
    const { rows, transitions } = applyStates(
      calculateFeatures(panels.monthly, registry),
    );
    const last = panels.daily.at(-1)!;
    const coverage = registry.map((s) => ({
      id: s.id,
      label: s.label,
      unit: s.unit,
      provider: s.provider,
      core: s.core,
      firstDate: observations[s.id]?.[0]?.date || null,
      lastDate: observations[s.id]?.at(-1)?.date || null,
      latest: last.values[s.id],
    }));
    const coreStale = coverage.filter(
      (s) => s.core && s.latest.status !== "fresh",
    );
    manifest.warnings.push(
      ...coreStale.map(
        (s) =>
          `${s.label} is ${s.latest.status}; latest observation ${s.latest.sourceDate || "none"}`,
      ),
    );
    const dashboard: Dashboard = {
      schema: "features-v1",
      ruleVersion: "rules-v1",
      runId,
      asOf,
      generatedAt: new Date().toISOString(),
      commonStart: panels.commonStart,
      firstScoreDate: rows.find((r) => r.score !== null)?.date || null,
      vintageNotice: VINTAGE_NOTICE,
      rows,
      transitions,
      coverage,
      registry,
      warnings: manifest.warnings,
      configHash: sha256(JSON.stringify({ RULES, registry })),
    };
    await fs.mkdir(gold, { recursive: true });
    await atomicJson(path.join(gold, "rules.json"), {
      RULES,
      registry,
      seed: seedMeta,
      configHash: dashboard.configHash,
    });
    await atomicJson(path.join(gold, "dashboard.json"), dashboard);
    await writeCsv(
      path.join(gold, "features.csv"),
      rows.map((r) => ({
        date: r.date,
        period: r.period,
        decisionDate: r.decisionDate,
        complete: r.complete,
        ...Object.fromEntries(
          Object.entries(r.values).map(([id, p]) => [id, p.value]),
        ),
        ...r.features,
        score: r.score,
        candidateState: r.candidateState,
        confirmedState: r.confirmedState,
        confirmedSince: r.confirmedSince,
        pendingState: r.pendingState,
        pendingCount: r.pendingCount,
        warning: r.warning,
        changed: r.changed,
        ...Object.fromEntries(
          r.components.map((c) => ["vote_" + c.id, c.vote]),
        ),
      })),
    );
    await checkpoint();
    await atomicJson(path.join(gold, "complete.json"), {
      runId,
      completedAt: new Date().toISOString(),
    });
    await atomicJson(path.join(root, "current.json"), {
      runId,
      publishedAt: dashboard.generatedAt,
      asOf,
    });
    await status("Snapshot ready", "success");
    return dashboard;
  } catch (error) {
    await status(
      "Update failed; last successful snapshot retained",
      "error",
      (error as Error).message,
    );
    throw error;
  } finally {
    await unlock();
  }
}
