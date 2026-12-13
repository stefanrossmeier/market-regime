import fs from "node:fs";
import path from "node:path";

export type StorageEnvironment = Readonly<Record<string, string | undefined>>;
export type StorageConfig = {
  schema: "market-regime-storage-v1";
  repositoryPath: string;
  dataSubdirectory: string;
  remoteUrl: string | null;
  branch: string;
};
export type StorageLocation = {
  repositoryRoot: string | null;
  dataDirectory: string;
  remoteUrl: string | null;
  branch: string;
};
const within = (parent: string, child: string) => {
  const relative = path.relative(parent, child);
  return (
    relative === "" ||
    (!relative.startsWith(".." + path.sep) &&
      relative !== ".." &&
      !path.isAbsolute(relative))
  );
};
// Resolve existing ancestors too, so a symlink cannot put the backing checkout
// inside the application repository while looking like a separate path.
function canonical(file: string): string {
  if (fs.existsSync(file)) return fs.realpathSync(file);
  const parent = path.dirname(file);
  return parent === file
    ? file
    : path.join(canonical(parent), path.basename(file));
}
export function resolveStorageLocation(
  projectRoot: string,
  env: StorageEnvironment = process.env,
): StorageLocation {
  if (env.REGIME_DATA_DIR?.trim())
    return {
      repositoryRoot: null,
      dataDirectory: path.resolve(projectRoot, env.REGIME_DATA_DIR),
      remoteUrl: null,
      branch: "main",
    };
  const baseFile = path.resolve(
      projectRoot,
      env.REGIME_STORAGE_CONFIG || "config/storage.json",
    ),
    base = JSON.parse(fs.readFileSync(baseFile, "utf8")),
    localFile = path.join(projectRoot, "config/storage.local.json"),
    config = {
      ...base,
      ...(!env.REGIME_STORAGE_CONFIG && fs.existsSync(localFile)
        ? JSON.parse(fs.readFileSync(localFile, "utf8"))
        : {}),
    } as StorageConfig;
  if (
    config.schema !== "market-regime-storage-v1" ||
    typeof config.repositoryPath !== "string" ||
    !config.repositoryPath.trim() ||
    typeof config.dataSubdirectory !== "string" ||
    !config.dataSubdirectory.trim() ||
    path.isAbsolute(config.dataSubdirectory) ||
    (config.remoteUrl !== null &&
      (typeof config.remoteUrl !== "string" || !config.remoteUrl.trim())) ||
    typeof config.branch !== "string" ||
    !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(config.branch) ||
    config.branch.includes("..")
  )
    throw new Error("Invalid market-regime storage configuration");
  const repositoryRoot = path.resolve(projectRoot, config.repositoryPath),
    dataDirectory = path.resolve(repositoryRoot, config.dataSubdirectory);
  if (
    within(canonical(projectRoot), canonical(repositoryRoot)) ||
    within(canonical(repositoryRoot), canonical(projectRoot))
  )
    throw new Error(
      "The data repository must be outside the application repository",
    );
  if (
    !within(canonical(repositoryRoot), canonical(dataDirectory)) ||
    dataDirectory === repositoryRoot
  )
    throw new Error(
      "The data subdirectory must remain inside the separate data repository",
    );
  return {
    repositoryRoot,
    dataDirectory,
    remoteUrl: config.remoteUrl,
    branch: config.branch,
  };
}
