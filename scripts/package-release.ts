import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { PROJECT_ROOT } from "../src/lib/config";
const run = (cmd: string, args: string[]) =>
  execFileSync(cmd, args, { cwd: PROJECT_ROOT, encoding: "utf8" }).trim();
async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--draft"))
    throw new Error("Usage: npm run release:package -- [--draft]");
  if (run("git", ["status", "--porcelain"]))
    throw new Error("A clean committed source tree is required");
  const pkg = JSON.parse(
      await fs.readFile(path.join(PROJECT_ROOT, "package.json"), "utf8"),
    ),
    version = pkg.version;
  if (!/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(version))
    throw new Error("Invalid release version");
  const commit = run("git", ["rev-parse", "HEAD"]),
    tag = `v${version}`,
    out = path.join(PROJECT_ROOT, "dist"),
    file = `market-regime-${version}.tar.gz`;
  await fs.mkdir(out, { recursive: true });
  const notes = await fs.readFile(
    path.join(PROJECT_ROOT, "docs/releases", `${tag}.md`),
    "utf8",
  );
  run("git", [
    "archive",
    "--format=tar.gz",
    `--prefix=market-regime-${version}/`,
    `--output=${path.join(out, file)}`,
    "HEAD",
  ]);
  const hash = createHash("sha256")
    .update(await fs.readFile(path.join(out, file)))
    .digest("hex");
  await fs.writeFile(path.join(out, "SHA256SUMS"), `${hash}  ${file}\n`);
  await fs.writeFile(path.join(out, "RELEASE_NOTES.md"), notes);
  const lock = JSON.parse(
    await fs.readFile(path.join(PROJECT_ROOT, "package-lock.json"), "utf8"),
  );
  const licenses = Object.entries(
    lock.packages as Record<string, { version?: string; license?: string }>,
  )
    .filter(([name]) => name)
    .map(([name, value]) => ({
      name,
      version: value.version,
      license: value.license || "UNDECLARED",
    }));
  if (licenses.some((p) => p.license === "UNDECLARED"))
    throw new Error(
      "Dependency license metadata is incomplete; review before release",
    );
  await fs.writeFile(
    path.join(out, "DEPENDENCY_LICENSES.json"),
    JSON.stringify(licenses, null, 2) + "\n",
  );
  await fs.writeFile(
    path.join(out, "release-manifest.json"),
    JSON.stringify(
      {
        name: pkg.name,
        version,
        commit,
        license: pkg.license,
        sourceArchive: file,
        sha256: hash,
        marketDataIncluded: false,
        dependenciesBundled: false,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    `Source release prepared in dist/: ${tag} at ${commit}. No market data or installed dependencies included.`,
  );
  if (!args.includes("--draft")) return;
  run("gh", ["auth", "status"]);
  const existing = spawnSync(
    "git",
    ["rev-parse", "--verify", `refs/tags/${tag}^{commit}`],
    { cwd: PROJECT_ROOT, encoding: "utf8" },
  );
  if (existing.status === 0 && existing.stdout.trim() !== commit)
    throw new Error("Release tag already points to another commit");
  if (existing.status !== 0)
    run("git", ["tag", "-a", tag, "-m", `Market Regime ${version}`]);
  run("git", ["push", "origin", `refs/tags/${tag}`]);
  const assets = [
    file,
    "SHA256SUMS",
    "release-manifest.json",
    "DEPENDENCY_LICENSES.json",
  ].map((name) => path.join(out, name));
  const release = spawnSync(
    "gh",
    ["release", "view", tag, "--json", "isDraft"],
    { cwd: PROJECT_ROOT, encoding: "utf8" },
  );
  if (release.status === 0) {
    if (!JSON.parse(release.stdout).isDraft)
      throw new Error("An existing published release will not be overwritten");
    run("gh", ["release", "upload", tag, ...assets, "--clobber"]);
  } else
    run("gh", [
      "release",
      "create",
      tag,
      "--draft",
      "--verify-tag",
      "--title",
      `Market Regime ${version}`,
      "--notes-file",
      path.join(out, "RELEASE_NOTES.md"),
      ...assets,
    ]);
  console.log("GitHub draft release prepared. Review it before publishing.");
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
