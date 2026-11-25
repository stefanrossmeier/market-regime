import fs from "node:fs/promises";
import { importDataset } from "../src/lib/imports";
import type { Unit } from "../src/lib/types";
const args = process.argv.slice(2),
  get = (key: string) => args[args.indexOf(key) + 1];
async function run() {
  if (!args.includes("--series") || !args.includes("--file"))
    throw new Error(
      'Usage: npm run import -- --series sector_tech --file /path/file.csv --label "Technology" --unit index',
    );
  const result = await importDataset(
    get("--series"),
    args.includes("--label") ? get("--label") : get("--series"),
    (args.includes("--unit") ? get("--unit") : "index") as Unit,
    await fs.readFile(get("--file"), "utf8"),
  );
  console.log(JSON.stringify(result, null, 2));
  console.log("Run npm run update to include the imported dataset.");
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
