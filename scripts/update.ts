import { updatePipeline } from "../src/lib/pipeline";
const args = process.argv.slice(2),
  at = args.indexOf("--as-of");
updatePipeline({
  offline: args.includes("--offline"),
  ...(at >= 0 ? { asOf: args[at + 1] } : {}),
})
  .then((r) =>
    console.log(
      JSON.stringify(
        {
          runId: r.runId,
          asOf: r.asOf,
          commonStart: r.commonStart,
          rows: r.rows.length,
          latest: r.rows.at(-1)?.candidateState,
          confirmed: r.rows.at(-1)?.confirmedState,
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
