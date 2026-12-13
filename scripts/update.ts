import { updatePipeline } from "../src/lib/pipeline";
import { ensureDataWorkspace } from "../src/lib/data-workspace";
const args = process.argv.slice(2);
let offline = false,
  asOf: string | undefined;
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === "--help") {
    console.log("Usage: npm run update -- [--offline] [--as-of YYYY-MM-DD]");
    process.exit(0);
  }
  if (arg === "--offline") {
    offline = true;
    continue;
  }
  if (arg === "--as-of" && args[i + 1] && !args[i + 1].startsWith("--")) {
    asOf = args[++i];
    continue;
  }
  throw new Error(`Unknown or incomplete option: ${arg}`);
}
ensureDataWorkspace()
  .then(() =>
    updatePipeline({
      offline,
      ...(asOf ? { asOf } : {}),
    }),
  )
  .then((r) =>
    console.log(
      JSON.stringify(
        {
          runId: r.runId,
          status: r.status,
          eligibleSession: r.eligibleSession,
          classifiedSessions: r.rows.filter((x) => x.result).length,
          latest: r.latest,
          warnings: r.warnings,
        },
        null,
        2,
      ),
    ),
  )
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
