import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { resolveStorageLocation } from "../src/lib/storage-config";
import { ensureDataWorkspace } from "../src/lib/data-workspace";
import { updatePipeline } from "../src/lib/pipeline";
import { readDashboard } from "../src/lib/storage";
import { sessionsBetween } from "../src/lib/calendar";
import { DEFAULT_CONFIG } from "../src/lib/regime-config";

async function installation(t: {
  after: (fn: () => Promise<unknown>) => void;
}) {
  const parent = await fs.mkdtemp(
      path.join(os.tmpdir(), "market-regime-data-"),
    ),
    app = path.join(parent, "market-regime");
  t.after(() => fs.rm(parent, { recursive: true, force: true }));
  await fs.mkdir(path.join(app, "config"), { recursive: true });
  await fs.writeFile(
    path.join(app, "config/storage.json"),
    JSON.stringify({
      schema: "market-regime-storage-v1",
      repositoryPath: "../market-regime-data",
      dataSubdirectory: "data",
      remoteUrl: null,
      branch: "main",
    }),
  );
  return { parent, app };
}
test("storage defaults to a separate sibling; local and environment overrides are explicit", async (t) => {
  const { parent, app } = await installation(t),
    location = resolveStorageLocation(app, {});
  assert.equal(
    location.repositoryRoot,
    path.join(parent, "market-regime-data"),
  );
  assert.equal(
    location.dataDirectory,
    path.join(parent, "market-regime-data/data"),
  );
  await fs.writeFile(
    path.join(app, "config/storage.local.json"),
    JSON.stringify({
      repositoryPath: "../custom-private",
      remoteUrl: "https://example.invalid/owner/private.git",
    }),
  );
  assert.equal(
    resolveStorageLocation(app, {}).repositoryRoot,
    path.join(parent, "custom-private"),
  );
  assert.equal(
    resolveStorageLocation(app, {}).remoteUrl,
    "https://example.invalid/owner/private.git",
  );
  assert.deepEqual(
    resolveStorageLocation(app, { REGIME_DATA_DIR: "../standalone" }),
    {
      repositoryRoot: null,
      dataDirectory: path.join(parent, "standalone"),
      remoteUrl: null,
      branch: "main",
    },
  );
  const alternative = path.join(parent, "other.json");
  await fs.copyFile(path.join(app, "config/storage.json"), alternative);
  assert.equal(
    resolveStorageLocation(app, { REGIME_STORAGE_CONFIG: alternative })
      .repositoryRoot,
    location.repositoryRoot,
  );
});
test("storage rejects nesting data repositories in the code tree, path escapes and symlink escapes", async (t) => {
  const { parent, app } = await installation(t),
    local = path.join(app, "config/storage.local.json");
  for (const override of [
    { repositoryPath: "private-data" },
    { repositoryPath: ".." },
    { dataSubdirectory: "../escape" },
    { dataSubdirectory: "." },
    { dataSubdirectory: "/absolute" },
    { branch: "bad..branch" },
  ]) {
    await fs.writeFile(local, JSON.stringify(override));
    assert.throws(
      () => resolveStorageLocation(app, {}),
      /outside|inside|Invalid/,
    );
  }
  await fs.symlink(app, path.join(parent, "linked-code"));
  await fs.writeFile(
    local,
    JSON.stringify({ repositoryPath: "../linked-code" }),
  );
  assert.throws(() => resolveStorageLocation(app, {}), /outside/);
  await fs.mkdir(path.join(parent, "market-regime-data"));
  await fs.symlink(
    path.join(parent, "escape"),
    path.join(parent, "market-regime-data/linked"),
  );
  await fs.mkdir(path.join(parent, "escape"));
  await fs.writeFile(local, JSON.stringify({ dataSubdirectory: "linked" }));
  assert.throws(() => resolveStorageLocation(app, {}), /inside/);
});
test("first-run initialization creates a local Git workspace without contacting a private remote", async (t) => {
  const { app } = await installation(t);
  await fs.writeFile(
    path.join(app, "config/storage.local.json"),
    JSON.stringify({
      remoteUrl: "https://example.invalid/unavailable-private.git",
    }),
  );
  const workspace = await ensureDataWorkspace({ projectRoot: app, env: {} }),
    repo = workspace.repositoryRoot!;
  assert.equal(
    execFileSync("git", ["-C", repo, "branch", "--show-current"], {
      encoding: "utf8",
    }).trim(),
    "main",
  );
  assert.equal(
    execFileSync("git", ["-C", repo, "remote"], { encoding: "utf8" }).trim(),
    "",
  );
  assert.equal(
    await fs.readFile(path.join(repo, ".gitattributes"), "utf8"),
    "* -text\n",
  );
  const exact = Buffer.from("DATE,VALUE\r\n2000-01-03,123\r\n");
  await fs.writeFile(path.join(workspace.dataDirectory, "provider.csv"), exact);
  execFileSync("git", [
    "-C",
    repo,
    "-c",
    "core.autocrlf=true",
    "add",
    "data/provider.csv",
  ]);
  assert.deepEqual(
    execFileSync("git", ["-C", repo, "show", ":data/provider.csv"]),
    exact,
  );
  await fs.writeFile(
    path.join(workspace.dataDirectory, "sentinel.json"),
    "preserve",
  );
  await ensureDataWorkspace({ projectRoot: app, env: {} });
  assert.equal(
    await fs.readFile(
      path.join(workspace.dataDirectory, "sentinel.json"),
      "utf8",
    ),
    "preserve",
  );
});
test("initialization refuses nonempty unrelated directories and cloning without an explicit remote", async (t) => {
  const { parent, app } = await installation(t);
  await assert.rejects(
    ensureDataWorkspace({ projectRoot: app, env: {}, clone: true }),
    /remoteUrl/,
  );
  const repo = path.join(parent, "market-regime-data");
  await fs.mkdir(repo);
  await fs.writeFile(path.join(repo, "keep.txt"), "unchanged");
  await assert.rejects(
    ensureDataWorkspace({ projectRoot: app, env: {} }),
    /not empty/,
  );
  assert.equal(
    await fs.readFile(path.join(repo, "keep.txt"), "utf8"),
    "unchanged",
  );
});
test("explicit cloning restores an existing backing checkout without creating data in the app", async (t) => {
  const { parent, app } = await installation(t),
    remote = path.join(parent, "seed");
  execFileSync("git", ["init", "--initial-branch", "main", remote]);
  await fs.mkdir(path.join(remote, "data"));
  await fs.writeFile(path.join(remote, "data/synthetic.json"), "{}");
  execFileSync("git", ["-C", remote, "add", "data/synthetic.json"]);
  execFileSync(
    "git",
    [
      "-C",
      remote,
      "-c",
      "user.name=Synthetic Test",
      "-c",
      "user.email=test@example.invalid",
      "commit",
      "-m",
      "Synthetic seed",
    ],
    { stdio: "pipe" },
  );
  await fs.writeFile(
    path.join(app, "config/storage.local.json"),
    JSON.stringify({ remoteUrl: remote }),
  );
  const workspace = await ensureDataWorkspace({
    projectRoot: app,
    env: {},
    clone: true,
  });
  assert.equal(
    await fs.readFile(
      path.join(workspace.dataDirectory, "synthetic.json"),
      "utf8",
    ),
    "{}",
  );
  assert.equal(
    await fs
      .stat(path.join(app, "data"))
      .then(() => true)
      .catch(() => false),
    false,
  );
  await ensureDataWorkspace({ projectRoot: app, env: {}, clone: true });
});

test("a new user can build every chart artifact from fresh provider responses in an empty data workspace", async (t) => {
  const { app } = await installation(t),
    location = await ensureDataWorkspace({ projectRoot: app, env: {} }),
    dates = sessionsBetween("2026-09-01", "2026-12-11"),
    calls: string[] = [];
  const report = await updatePipeline({
    root: location.dataDirectory,
    cutoff: "2026-12-12T09:00:00Z",
    config: {
      ...DEFAULT_CONFIG,
      trend: { ...DEFAULT_CONFIG.trend, lookbacks: [2, 3, 4] },
      volatility: {
        ...DEFAULT_CONFIG.volatility,
        realizedLookback: 2,
        percentileLookback: 5,
      },
    },
    fetcher: async (url) => {
      calls.push(url);
      const symbol = decodeURIComponent(
        new URL(url).pathname.split("/").at(-1)!,
      );
      const closes = dates.map((_, i) =>
        symbol === "^VIX" ? 18 + Math.sin(i) : 100 + i * 0.2 + Math.sin(i),
      );
      return JSON.stringify({
        chart: {
          result: [
            {
              meta: { symbol, dataGranularity: "1d" },
              timestamp: dates.map((d) => Date.parse(d + "T14:30:00Z") / 1000),
              indicators: {
                quote: [
                  {
                    open: closes,
                    high: closes.map((x) => x + 1),
                    low: closes.map((x) => x - 1),
                    close: closes,
                  },
                ],
              },
            },
          ],
        },
      });
    },
  });
  assert.equal(calls.length, 2);
  assert.equal(report.status, "OK");
  assert.equal(
    (await readDashboard(location.dataDirectory)).runId,
    report.runId,
  );
  for (const [layer, file] of [
    ["bronze", "sp500.json"],
    ["bronze", "vix.json"],
    ["silver", "sp500-monthly-ohlc.json"],
    ["gold", "dashboard.json"],
    ["gold", "monthly-zones.json"],
    ["gold", "chart-signals.json"],
    ["gold", "validation.json"],
    ["gold", "sensitivity.json"],
  ])
    await fs.access(
      path.join(location.dataDirectory, layer, report.runId, file),
    );
  const rebuilt = await updatePipeline({
    root: location.dataDirectory,
    cutoff: report.cutoff,
    config: report.config,
    offline: true,
  });
  assert.deepEqual(rebuilt.rows, report.rows);
  assert.equal(
    await fs
      .stat(path.join(app, "reference"))
      .then(() => true)
      .catch(() => false),
    false,
  );
});
