import fs from "node:fs/promises";
import path from "node:path";
import { dataRoot, readRegimeConfig } from "./config";
import { addDays, validDate } from "./dates";
import {
  latestEligibleSession,
  finalizedAt,
  sessionsBetween,
} from "./calendar";
import { parseYahoo, sourceUrl, fetchText, type Quote } from "./sources";
import { replayHistory, configIdentity } from "./regime";
import { parseYahooOhlc } from "./monthly-zone-data";
import { completedMonthlyBars } from "./monthly-zones";
import { buildMonthlyZones } from "./monthly-zone-store";
import { buildChartSignals } from "./chart-signals";
import { evaluateRegimes } from "./regime-evaluation";
import type { RegimeConfig } from "./regime-config";
import type {
  Manifest,
  RegimeReport,
  Session,
  Source,
  UpdateStatus,
} from "./regime-types";
import {
  acquireLock,
  atomicJson,
  jsonFile,
  sha256,
  updateStatus,
  writeCsv,
} from "./storage";
export type PipelineOptions = {
  root?: string;
  asOf?: string;
  cutoff?: string;
  offline?: boolean;
  fetcher?: (url: string) => Promise<string>;
  config?: RegimeConfig;
};
export function alignQuotes(
  prices: Quote[],
  vix: Quote[],
  eligible: string,
): Session[] {
  const p = new Map(prices.map((x) => [x.date, x.value])),
    v = new Map(vix.map((x) => [x.date, x.value]));
  const start = [prices[0]?.date, vix[0]?.date].filter(Boolean).sort().at(-1);
  if (!start) throw new Error("Both price series are required");
  return sessionsBetween(start, eligible).map((date) => ({
    date,
    sp500: p.get(date) ?? null,
    vix: v.get(date) ?? null,
    availableAt: finalizedAt(date),
  }));
}
export async function updatePipeline(options: PipelineOptions = {}) {
  const now = new Date().toISOString();
  if (
    options.asOf &&
    (!validDate(options.asOf) ||
      options.asOf < "1990-01-02" ||
      options.asOf > now.slice(0, 10))
  )
    throw new Error("asOf must be a real date from 1990 through today");
  const cutoff =
    options.cutoff ||
    (options.asOf
      ? new Date(
          Math.min(
            Date.parse(addDays(options.asOf, 1) + "T04:59:59Z"),
            Date.parse(now),
          ),
        ).toISOString()
      : now);
  if (
    !Number.isFinite(Date.parse(cutoff)) ||
    Date.parse(cutoff) > Date.parse(now)
  )
    throw new Error("Invalid or future cutoff");
  const eligible = latestEligibleSession(cutoff),
    config = options.config || readRegimeConfig(),
    configHash = configIdentity(config),
    root = options.root || dataRoot(),
    unlock = await acquireLock(root);
  const startedAt = new Date().toISOString(),
    runId =
      startedAt.replace(/[^0-9]/g, "") + "-" + crypto.randomUUID().slice(0, 8);
  const bronze = path.join(root, "bronze", runId),
    silver = path.join(root, "silver", runId),
    gold = path.join(root, "gold", runId);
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
  const manifest: Manifest = {
    schema: "regime-bronze-v2",
    runId,
    cutoff,
    sources: [],
    warnings: [],
  };
  try {
    await status("Retrieving S&P 500 and VIX daily closes");
    await fs.mkdir(bronze, { recursive: true });
    let previousManifest: {
        sources: ({
          series?: { id: string; symbol: string };
        } & Partial<Source>)[];
      } | null = null,
      previousId: string | undefined;
    if (options.offline) {
      previousId = (
        await jsonFile<{ runId: string }>(path.join(root, "current.json"))
      ).runId;
      previousManifest = await jsonFile(
        path.join(root, "bronze", previousId, "manifest.json"),
      );
      manifest.warnings.push(
        "Offline rebuild; original retrieval dates retained.",
      );
    }
    const quotes: Record<string, Quote[]> = {};
    for (const [id, symbol] of [
      ["sp500", "^GSPC"],
      ["vix", "^VIX"],
    ] as const) {
      const file = id + ".json",
        url = sourceUrl(symbol, cutoff);
      let text: string, source: Source;
      if (options.offline) {
        const old = previousManifest!.sources.find(
          (s) => (s.id || s.series?.id) === id,
        );
        if (!old?.file || !old.sha256 || !old.retrievedAt)
          throw new Error(`Missing retained bronze source: ${id}`);
        text = await fs.readFile(
          path.join(root, "bronze", previousId!, old.file),
          "utf8",
        );
        if (sha256(text) !== old.sha256)
          throw new Error(`Bronze checksum mismatch: ${id}`);
        source = {
          id,
          symbol,
          file,
          url: old.url || url,
          retrievedAt: old.retrievedAt,
          sha256: old.sha256,
          bytes: Buffer.byteLength(text),
        };
      } else {
        text = await (options.fetcher || fetchText)(url);
        source = {
          id,
          symbol,
          file,
          url,
          retrievedAt: new Date().toISOString(),
          sha256: sha256(text),
          bytes: Buffer.byteLength(text),
        };
      }
      await fs.writeFile(path.join(bronze, file), text, { flag: "wx" });
      manifest.sources.push(source);
      await atomicJson(path.join(bronze, "manifest.json"), manifest);
      quotes[id] = parseYahoo(text, symbol, manifest.warnings).filter(
        (x) => x.date <= eligible,
      );
    }
    await atomicJson(path.join(bronze, "manifest.json"), manifest);
    await status("Aligning final closes to equity trading sessions");
    const sessions = alignQuotes(quotes.sp500, quotes.vix, eligible);
    if (!sessions.length) throw new Error("No eligible aligned history");
    await fs.mkdir(silver, { recursive: true });
    await atomicJson(path.join(silver, "sessions.json"), sessions);
    const ohlc = parseYahooOhlc(
      await fs.readFile(path.join(bronze, "sp500.json"), "utf8"),
      "^GSPC",
      eligible,
    );
    await atomicJson(path.join(silver, "sp500-ohlc.json"), ohlc.bars);
    await atomicJson(
      path.join(silver, "sp500-monthly-ohlc.json"),
      completedMonthlyBars(ohlc.bars, eligible),
    );
    await writeCsv(path.join(silver, "sessions.csv"), sessions);
    await status("Replaying the six-state regime model");
    // Full causal replay intentionally invalidates all prior state on corrections/config changes.
    const { rows, state } = replayHistory(sessions, config),
      latest = rows.findLast((x) => x.result)?.result || null;
    const current = rows.at(-1)!,
      reportStatus = current.result ? "OK" : latest ? "STALE" : current.status;
    const warnings = [...manifest.warnings];
    const gaps = rows.filter((x) => x.status === "INVALID_DATA");
    if (gaps.length)
      warnings.push(
        `${gaps.length} expected sessions have missing closes. Features and state restart only after full valid windows.`,
      );
    if (reportStatus === "STALE")
      warnings.push(
        `Latest eligible session ${eligible} is unavailable; last valid classification remains effective ${latest!.asOfSession}.`,
      );
    const report: RegimeReport = {
      schema: "regime-v1",
      runId,
      calculatedAt: new Date().toISOString(),
      cutoff,
      eligibleSession: eligible,
      modelVersion: config.modelVersion,
      configHash,
      config,
      status: reportStatus,
      latest,
      rows,
      sources: manifest.sources,
      warnings,
    };
    await fs.mkdir(gold, { recursive: true });
    await atomicJson(path.join(gold, "dashboard.json"), report);
    await atomicJson(path.join(gold, "state.json"), state);
    await atomicJson(
      path.join(gold, "monthly-zones.json"),
      buildMonthlyZones(report, ohlc.bars, ohlc.warnings),
    );
    await atomicJson(
      path.join(gold, "chart-signals.json"),
      buildChartSignals(report),
    );
    await atomicJson(path.join(gold, "config.json"), { config, configHash });
    await writeCsv(
      path.join(gold, "regimes.csv"),
      rows.map((r) => ({
        date: r.date,
        sp500: r.sp500,
        vix: r.vix,
        status: r.status,
        regime: r.result?.regime,
        regimeId: r.result?.regimeId,
        trendRaw: r.result?.trend.rawScore,
        trend: r.result?.trend.score,
        volatilityRaw: r.result?.volatility.rawScore,
        volatility: r.result?.volatility.score,
        realizedVolatilityPct: r.result?.volatility.realizedVolatilityPct,
        duration: r.result?.regimeDurationSessions,
        regimeStartDate: r.result?.regimeStartDate,
        previousRegime: r.result?.previousRegime,
        previousSessionRegime: r.result?.previousSessionRegime,
        regimeChanged: r.result?.regimeChanged,
        warnings: r.warnings.join("; "),
      })),
    );
    const metrics = evaluateRegimes(rows, config.annualizationSessions);
    await atomicJson(path.join(gold, "validation.json"), {
      modelVersion: config.modelVersion,
      configHash,
      sources: manifest.sources,
      ...metrics,
    });
    // Challengers share the same history; this is descriptive sensitivity analysis, not parameter optimization.
    const variants = [
      {
        name: "stateless-unsmoothed",
        config: { ...config, hysteresis: false, emaSpan: 1 },
      },
      {
        name: "vix-only",
        config: {
          ...config,
          volatility: {
            ...config.volatility,
            realizedWeight: 0,
            impliedWeight: 1,
          },
        },
      },
      {
        name: "realized-only",
        config: {
          ...config,
          volatility: {
            ...config.volatility,
            realizedWeight: 1,
            impliedWeight: 0,
          },
        },
      },
      { name: "ema-span-10", config: { ...config, emaSpan: 10 } },
    ];
    const sensitivity = variants.map((variant) => ({
      name: variant.name,
      configHash: configIdentity(variant.config),
      ...evaluateRegimes(
        replayHistory(sessions, variant.config).rows,
        config.annualizationSessions,
      ),
    }));
    await atomicJson(path.join(gold, "sensitivity.json"), {
      notice:
        "Fixed proposed parameters; no fitted optimization or out-of-sample performance claim.",
      variants: sensitivity,
    });
    await atomicJson(path.join(gold, "complete.json"), {
      runId,
      completedAt: new Date().toISOString(),
    });
    await atomicJson(path.join(root, "current.json"), {
      runId,
      publishedAt: new Date().toISOString(),
      asOf: eligible,
      schema: report.schema,
    });
    await status("Regime snapshot published", "success");
    return report;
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
