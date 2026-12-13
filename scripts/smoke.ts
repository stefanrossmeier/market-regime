import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import net from "node:net";
import assert from "node:assert/strict";
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { PROJECT_ROOT } from "../src/lib/config";
import { updatePipeline } from "../src/lib/pipeline";
import { sessionsBetween, latestEligibleSession } from "../src/lib/calendar";
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function main() {
  await fs.access(path.join(PROJECT_ROOT, ".next/BUILD_ID"));
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "market-regime-smoke-"));
  let child: ChildProcess | undefined;
  try {
    const dates = sessionsBetween(
      "2018-01-02",
      latestEligibleSession(new Date().toISOString()),
    );
    const report = await updatePipeline({
      root,
      fetcher: async (url) => {
        const symbol = decodeURIComponent(
          new URL(url).pathname.split("/").at(-1)!,
        );
        const close = dates.map((_, i) =>
          symbol === "^VIX"
            ? 20 + 5 * Math.sin(i / 10)
            : 100 * Math.exp(i * 0.00015 + 0.1 * Math.sin(i / 120)),
        );
        return JSON.stringify({
          chart: {
            result: [
              {
                meta: { symbol, dataGranularity: "1d" },
                timestamp: dates.map(
                  (d) => Date.parse(d + "T14:30:00Z") / 1000,
                ),
                indicators: {
                  quote: [
                    {
                      open: close,
                      high: close.map((x) => x * 1.01),
                      low: close.map((x) => x * 0.99),
                      close,
                    },
                  ],
                },
              },
            ],
          },
        });
      },
    });
    assert.equal(report.status, "OK");
    const env = {
      ...process.env,
      REGIME_DATA_DIR: root,
      NODE_ENV: "production" as const,
    };
    execFileSync(
      process.execPath,
      ["--import", "tsx", "scripts/prepare-data.ts", "--offline"],
      { cwd: PROJECT_ROOT, env, stdio: "pipe" },
    );
    const socket = net.createServer();
    socket.listen(0, "127.0.0.1");
    await once(socket, "listening");
    const port = (socket.address() as net.AddressInfo).port;
    await new Promise<void>((resolve, reject) =>
      socket.close((error) => (error ? reject(error) : resolve())),
    );
    child = spawn(
      process.execPath,
      [
        path.join(PROJECT_ROOT, "node_modules/next/dist/bin/next"),
        "start",
        "--hostname",
        "127.0.0.1",
        "--port",
        String(port),
      ],
      { cwd: PROJECT_ROOT, env, stdio: "pipe" },
    );
    let output = "";
    child.stdout?.on("data", (data) => (output += data));
    child.stderr?.on("data", (data) => (output += data));
    child.on("error", (error) => (output += error.message));
    const base = `http://127.0.0.1:${port}`;
    let ready = false;
    for (let i = 0; i < 150; i++) {
      if (child.exitCode !== null) throw new Error(output);
      try {
        const response = await fetch(base, {
          signal: AbortSignal.timeout(1000),
        });
        if (response.ok) {
          ready = true;
          break;
        }
      } catch {}
      await wait(200);
    }
    assert(ready, `Server failed to start: ${output}`);
    for (const endpoint of [
      "dashboard",
      "zones",
      "signals",
      "status",
      "runs",
      "export",
    ]) {
      const response = await fetch(`${base}/api/${endpoint}`);
      assert.equal(response.status, 200, endpoint);
      if (["dashboard", "zones", "signals"].includes(endpoint)) {
        const body = await response.json();
        assert.equal(body.sourceRunId || body.runId, report.runId);
      }
    }
    const denied = await fetch(`${base}/api/update`, {
      method: "POST",
      headers: { Origin: "https://example.invalid" },
    });
    assert([400, 403].includes(denied.status));
    assert.equal(
      JSON.parse(await fs.readFile(path.join(root, "current.json"), "utf8"))
        .runId,
      report.runId,
    );
    console.log(
      "Synthetic smoke passed: empty-storage reconstruction, offline preparation, production server, data APIs and cross-origin refresh rejection. No provider download or private data used.",
    );
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill("SIGTERM");
      await Promise.race([once(child, "exit"), wait(5000)]);
      if (child.exitCode === null && child.signalCode === null) {
        child.kill("SIGKILL");
        await once(child, "exit");
      }
    }
    await fs.rm(root, { recursive: true, force: true });
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
