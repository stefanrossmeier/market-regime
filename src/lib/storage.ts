import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { dataRoot } from "./config";
import type { Dashboard, UpdateStatus } from "./types";
export const sha256 = (s: string | Buffer) =>
  createHash("sha256").update(s).digest("hex");
export async function jsonFile<T>(file: string): Promise<T> {
  return JSON.parse(await fs.readFile(file, "utf8"));
}
export async function atomicJson(file: string, value: unknown) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(value, null, 2) + "\n");
  await fs.rename(temporary, file);
}
export async function writeCsv(file: string, rows: Record<string, unknown>[]) {
  const columns = [...new Set(rows.flatMap(Object.keys))];
  const cell = (x: unknown) => {
    const s = x == null ? "" : String(x);
    return /[",\n\r]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
  };
  await fs.writeFile(
    file,
    [
      columns.join(","),
      ...rows.map((r) => columns.map((c) => cell(r[c])).join(",")),
    ].join("\n") + "\n",
  );
}
export async function acquireLock(root = dataRoot()) {
  await fs.mkdir(root, { recursive: true });
  const file = path.join(root, ".update.lock");
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const handle = await fs.open(file, "wx");
      await handle.writeFile(
        JSON.stringify({ pid: process.pid, at: new Date().toISOString() }),
      );
      await handle.close();
      return async () => {
        await fs.unlink(file).catch(() => {});
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      let alive = true;
      try {
        const owner = await jsonFile<{ pid: number }>(file);
        if (!Number.isSafeInteger(owner.pid) || owner.pid <= 0)
          throw new Error("Invalid lock owner");
        try {
          process.kill(owner.pid, 0);
        } catch (e) {
          alive = (e as NodeJS.ErrnoException).code !== "ESRCH";
        }
      } catch {
        throw new Error(
          "Update lock is unreadable; inspect data/.update.lock before retrying",
        );
      }
      if (alive) throw new Error("An update or import is already running");
      await fs.unlink(file).catch(() => {});
    }
  }
  throw new Error("Could not acquire update lock");
}
export async function updateStatus(status: UpdateStatus, root = dataRoot()) {
  await atomicJson(path.join(root, "update-status.json"), status);
}
export async function readDashboard(root = dataRoot()): Promise<Dashboard> {
  const pointer = await jsonFile<{ runId: string }>(
    path.join(root, "current.json"),
  );
  if (!/^[a-zA-Z0-9_-]+$/.test(pointer.runId))
    throw new Error("Invalid run pointer");
  return jsonFile<Dashboard>(
    path.join(root, "gold", pointer.runId, "dashboard.json"),
  );
}
export async function runHistory(root = dataRoot()) {
  const dirs = await fs.readdir(path.join(root, "gold")).catch(() => []);
  const history = await Promise.all(
    dirs.map(async (id) => {
      try {
        await fs.access(path.join(root, "gold", id, "complete.json"));
        const r = await jsonFile<Dashboard>(
          path.join(root, "gold", id, "dashboard.json"),
        );
        return {
          runId: r.runId,
          generatedAt: r.generatedAt,
          asOf: r.asOf,
          ruleVersion: r.ruleVersion,
        };
      } catch {
        return null;
      }
    }),
  );
  return history
    .filter((x) => x !== null)
    .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt))
    .slice(0, 100);
}
