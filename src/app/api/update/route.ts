import path from "node:path";
import fs from "node:fs/promises";
import { spawn } from "node:child_process";
import { PROJECT_ROOT } from "@/lib/config";
import { ensureDataWorkspace } from "@/lib/data-workspace";
import { acquireLock, jsonFile, updateStatus } from "@/lib/storage";
import type { UpdateStatus } from "@/lib/regime-types";
import { localRequest, errorResponse } from "@/lib/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  let release: (() => Promise<void>) | undefined;
  try {
    localRequest(request);
    const root = (await ensureDataWorkspace()).dataDirectory;
    release = await acquireLock(path.join(root, "launch"));
    const last = await jsonFile<UpdateStatus>(
      path.join(root, "update-status.json"),
    ).catch(() => null);
    if (last?.state === "running" && last.pid) {
      let alive = false;
      try {
        process.kill(last.pid, 0);
        alive = true;
      } catch {}
      if (alive)
        return Response.json(
          { error: "An update is already running" },
          { status: 409 },
        );
    }
    const testLock = await acquireLock(root);
    await testLock();
    const log = await fs.open(path.join(root, "update-output.log"), "a");
    const child = spawn(
      process.execPath,
      ["--import", "tsx", path.join(PROJECT_ROOT, "scripts", "update.ts")],
      {
        cwd: PROJECT_ROOT,
        env: { ...process.env, REGIME_DATA_DIR: root },
        detached: true,
        stdio: ["ignore", log.fd, log.fd],
      },
    );
    if (!child.pid) throw new Error("Could not start update process");
    // The child owns all pipeline work and the lock; the request remains short-lived.
    await updateStatus(
      {
        state: "running",
        stage: "Starting data refresh",
        startedAt: new Date().toISOString(),
        pid: child.pid,
      },
      root,
    );
    child.unref();
    await log.close();
    return Response.json({ started: true, pid: child.pid }, { status: 202 });
  } catch (e) {
    return errorResponse(
      e,
      /already running/.test((e as Error).message) ? 409 : 400,
    );
  } finally {
    await release?.();
  }
}
