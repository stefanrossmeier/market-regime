import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
const git = (args, input) =>
  execFileSync("git", args, { encoding: "utf8", input });
const forbidden = (p) =>
  /^(?:data|reference|market-regime-data|node_modules|\.next|dist|coverage)(?:\/|$)/.test(
    p,
  ) ||
  /^docs\/(?:screenshots|local)\//.test(p) ||
  p === "config/storage.local.json" ||
  /^\.env/.test(p) ||
  /\.(?:csv|tsv|parquet|arrow|feather|bundle|sqlite3?|db|png|jpe?g|zip|tgz)$/.test(
    p,
  ) ||
  /^docs\/.*-results\.json$/.test(p);
const secrets =
  /(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|AKIA[A-Z0-9]{16}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/;
const top = spawnSync("git", ["rev-parse", "--show-toplevel"], {
  encoding: "utf8",
});
const hasGit =
  top.status === 0 &&
  fs.realpathSync(top.stdout.trim()) === fs.realpathSync(process.cwd());
function exportedFiles(directory = "") {
  const ignored = new Set([
    "node_modules",
    ".next",
    "dist",
    "coverage",
    ".git",
  ]);
  return fs
    .readdirSync(directory || ".", { withFileTypes: true })
    .flatMap((entry) => {
      const file = path.join(directory, entry.name);
      if (
        (!directory && ignored.has(entry.name)) ||
        file === "config/storage.local.json" ||
        entry.name.startsWith(".env")
      )
        return [];
      return entry.isDirectory() ? exportedFiles(file) : [file];
    });
}
const files = hasGit
  ? [
      ...new Set(
        git(["ls-files", "--cached", "--others", "--exclude-standard", "-z"])
          .split("\0")
          .filter(Boolean),
      ),
    ]
  : exportedFiles();
for (const file of files) {
  if (forbidden(file))
    throw new Error(`Private/generated file would be published: ${file}`);
  if (fs.existsSync(file) && secrets.test(fs.readFileSync(file, "utf8")))
    throw new Error(`Possible credential in ${file}; remove it before release`);
}
for (const required of [
  "README.md",
  "QUICKSTART.md",
  "LICENSE",
  "NOTICE",
  "THIRD_PARTY_NOTICES.md",
  "CHANGELOG.md",
  "CONTRIBUTING.md",
  "CODE_OF_CONDUCT.md",
  "SECURITY.md",
  "docs/RELEASING.md",
])
  if (!files.includes(required))
    throw new Error(`Missing publication document: ${required}`);
const objects = (hasGit ? git(["rev-list", "--objects", "--all"]) : "")
  .trim()
  .split("\n")
  .filter(Boolean);
for (const line of objects) {
  const space = line.indexOf(" ");
  if (space >= 0 && forbidden(line.slice(space + 1)))
    throw new Error(
      `Data-bearing path remains in reachable Git history: ${line.slice(space + 1)}`,
    );
}
const ids = [...new Set(objects.map((line) => line.split(" ")[0]))];
const types =
  hasGit && ids.length
    ? git(
        ["cat-file", "--batch-check=%(objectname) %(objecttype)"],
        ids.join("\n") + "\n",
      )
    : "";
for (const row of types.trim().split("\n").filter(Boolean)) {
  const [id, type] = row.split(" ");
  if (type === "blob" && secrets.test(git(["cat-file", "blob", id])))
    throw new Error(`Possible credential in historical object ${id}`);
}
for (const file of files.filter((p) => p.endsWith(".md") && fs.existsSync(p))) {
  const text = fs.readFileSync(file, "utf8").replace(/```[\s\S]*?```/g, "");
  for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const target = match[1].split("#")[0].replace(/^<|>$/g, "");
    if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
    if (
      path.isAbsolute(target) ||
      !fs.existsSync(
        path.resolve(path.dirname(file), decodeURIComponent(target)),
      )
    )
      throw new Error(
        `Broken/local-machine documentation link: ${file} -> ${target}`,
      );
  }
}
console.log(
  `Publication checks passed (${hasGit ? "Git checkout" : "source export; no history present"}): ${files.length} source files, reachable history, credentials patterns, required documents and local documentation links.`,
);
