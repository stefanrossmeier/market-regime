import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { PROJECT_ROOT } from "./config";
import {
  resolveStorageLocation,
  type StorageEnvironment,
} from "./storage-config";

const runGit = (args: string[]) =>
  execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  }).trim();
const localIgnore = `# Credentials and transient process state never belong in the data history.
.env*
secrets/
credentials/
*.pem
*.key
*.p12
*.pfx
*.log
.DS_Store
**/.DS_Store
**/.update.lock
**/update-status.json
**/private-archive/
local-backups/
`;
export async function ensureDataWorkspace(
  options: {
    projectRoot?: string;
    env?: StorageEnvironment;
    clone?: boolean;
  } = {},
) {
  const location = resolveStorageLocation(
      options.projectRoot || PROJECT_ROOT,
      options.env,
    ),
    repo = location.repositoryRoot;
  if (!repo) {
    if (options.clone)
      throw new Error(
        "Cloning requires repository configuration, not REGIME_DATA_DIR",
      );
    await fs.mkdir(location.dataDirectory, { recursive: true });
    return location;
  }
  const gitEntry = path.join(repo, ".git");
  let hasGit = false;
  try {
    await fs.access(gitEntry);
    hasGit = true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  if (hasGit) {
    const top = await fs.realpath(
      runGit(["-C", repo, "rev-parse", "--show-toplevel"]),
    );
    if (top !== (await fs.realpath(repo)))
      throw new Error("The backing path is not a standalone data repository");
    if (
      options.clone &&
      location.remoteUrl &&
      runGit(["-C", repo, "remote", "get-url", "origin"]) !== location.remoteUrl
    )
      throw new Error(
        "Existing data repository origin differs from the configured clone URL",
      );
  } else {
    const files = await fs.readdir(repo).catch((error) => {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    });
    if (files.length)
      throw new Error(
        "Data repository path is not empty; configure an existing checkout or choose another path",
      );
    if (options.clone) {
      if (!location.remoteUrl)
        throw new Error(
          "Set remoteUrl in local storage configuration before cloning",
        );
      await fs.mkdir(path.dirname(repo), { recursive: true });
      runGit([
        "clone",
        "--branch",
        location.branch,
        "--",
        location.remoteUrl,
        repo,
      ]);
    } else {
      await fs.mkdir(repo, { recursive: true });
      runGit(["init", "--initial-branch", location.branch, "--", repo]);
      await fs.writeFile(path.join(repo, ".gitignore"), localIgnore, {
        flag: "wx",
      });
      await fs.writeFile(path.join(repo, ".gitattributes"), "* -text\n", {
        flag: "wx",
      });
      await fs.writeFile(
        path.join(repo, "README.md"),
        "# Market Regime local data\n\nLocal provider inputs and medallion outputs. No remote is required. Do not publish these data without applicable rights. The application creates inputs from fresh downloads when you run npm run update.\n",
        { flag: "wx" },
      );
    }
  }
  await fs.mkdir(location.dataDirectory, { recursive: true });
  return location;
}
