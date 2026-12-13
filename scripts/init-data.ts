import { ensureDataWorkspace } from "../src/lib/data-workspace";
const args = process.argv.slice(2);
if (args.some((arg) => arg !== "--clone"))
  throw new Error("Usage: npm run data:init -- [--clone]");
ensureDataWorkspace({ clone: args.includes("--clone") })
  .then((location) => console.log(JSON.stringify(location, null, 2)))
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
