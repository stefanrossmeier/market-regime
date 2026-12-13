import fs from "node:fs/promises";
import path from "node:path";
import { ensureDataWorkspace } from "../src/lib/data-workspace";
import { readDashboard, jsonFile } from "../src/lib/storage";
import { updatePipeline } from "../src/lib/pipeline";
const args = process.argv.slice(2);
if (args.some((arg) => arg !== "--offline"))
  throw new Error("Usage: npm run data:prepare -- [--offline]");
async function main() {
  const { dataDirectory: root } = await ensureDataWorkspace();
  const exists = await fs
    .access(path.join(root, "current.json"))
    .then(() => true)
    .catch((error) => {
      if (error.code === "ENOENT") return false;
      throw error;
    });
  if (!exists) {
    if (args.includes("--offline"))
      throw new Error(
        "No retained snapshot is available. Run npm run data:download when authorized network access is available.",
      );
    await updatePipeline({ root });
    console.log("Initial data downloaded and chart artifacts generated.");
    return;
  }
  const pointer = await jsonFile<{ schema?: string }>(
    path.join(root, "current.json"),
  );
  if (pointer.schema !== "regime-v1") {
    await updatePipeline({ root, offline: true });
    console.log(
      "Legacy snapshot upgraded from retained bronze without network.",
    );
    return;
  }
  const report = await readDashboard(root);
  console.log(
    `Using retained snapshot ${report.runId} (${report.status}). Run npm run update for fresh data.`,
  );
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
