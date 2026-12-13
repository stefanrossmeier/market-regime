import { fileURLToPath } from "node:url";
import path from "node:path";
import { readFileSync } from "node:fs";
import { resolveStorageLocation } from "./storage-config";
import { DEFAULT_CONFIG, validateConfig } from "./regime-config";
function locateRoot() {
  for (const start of [
    path.dirname(fileURLToPath(import.meta.url)),
    process.cwd(),
  ]) {
    let dir = start;
    for (let i = 0; i < 12; i++) {
      try {
        if (
          JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8"))
            .name === "market-regime"
        )
          return dir;
      } catch {}
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  throw new Error("Cannot locate project root");
}
export const PROJECT_ROOT = locateRoot();
export const dataRoot = () =>
  resolveStorageLocation(PROJECT_ROOT).dataDirectory;
export function readRegimeConfig() {
  const config = JSON.parse(
    readFileSync(path.join(PROJECT_ROOT, "config/regime.json"), "utf8"),
  );
  return validateConfig(config as typeof DEFAULT_CONFIG);
}
