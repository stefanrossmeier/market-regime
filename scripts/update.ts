import { updatePipeline } from "../src/lib/pipeline";
import { ensureDataWorkspace } from "../src/lib/data-workspace";
const args = process.argv.slice(2),
  at = args.indexOf("--as-of");
if (at >= 0 && !args[at + 1]) throw new Error("--as-of requires YYYY-MM-DD");
ensureDataWorkspace()
  .then(() =>
    updatePipeline({
      offline: args.includes("--offline"),
      ...(at >= 0 ? { asOf: args[at + 1] } : {}),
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
