import fs from "node:fs/promises";
import path from "node:path";
import { PROJECT_ROOT, readRegimeConfig } from "../src/lib/config";
import { resolveStorageLocation } from "../src/lib/storage-config";
import { readDashboard } from "../src/lib/storage";
async function main() {
  if (process.argv.length > 2) throw new Error("Usage: npm run doctor");
  const storage = resolveStorageLocation(PROJECT_ROOT);
  readRegimeConfig();
  console.log(
    JSON.stringify(
      {
        node: process.version,
        application: PROJECT_ROOT,
        dataDirectory: storage.dataDirectory,
        dataRepository: storage.repositoryRoot,
        privateRemoteConfigured: !!storage.remoteUrl,
        buildPresent: await fs
          .access(path.join(PROJECT_ROOT, ".next/BUILD_ID"))
          .then(() => true)
          .catch(() => false),
      },
      null,
      2,
    ),
  );
  const report = await readDashboard(storage.dataDirectory);
  console.log(
    JSON.stringify(
      {
        runId: report.runId,
        status: report.status,
        asOf: report.eligibleSession,
        warnings: report.warnings,
      },
      null,
      2,
    ),
  );
  if (report.status !== "OK") process.exitCode = 1;
}
main().catch((error) => {
  console.error(`Diagnostic: ${error.message}`);
  console.error("See QUICKSTART.md for first-run setup and troubleshooting.");
  process.exitCode = 1;
});
