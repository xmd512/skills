#!/usr/bin/env node
// Type-checks the repo's JavaScript from its JSDoc comments (tsc --checkJs).
// The compiler is a tool, not a dependency: it is installed into .typecheck/
// (git-ignored) at the versions pinned here, so package.json stays empty and
// nothing a skill ships changes.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** Exact versions only: a range would let the check change under an unchanged repo. */
export const TOOLS = Object.freeze({ typescript: "7.1.2", "@types/node": "22.20.8" });

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const toolDir = join(root, ".typecheck");

/**
 * @param {string} name
 * @returns {string | null} the version installed in .typecheck/, or null
 */
function installedVersion(name) {
  const file = join(toolDir, "node_modules", name, "package.json");
  if (!existsSync(file)) return null;
  const version = /** @type {{ version?: unknown }} */ (JSON.parse(readFileSync(file, "utf8"))).version;
  return typeof version === "string" ? version : null;
}

/**
 * @param {Readonly<Record<string, string>>} tools pinned name -> version
 * @param {(name: string) => string | null} versionOf
 * @returns {string[]} `name@version` for each tool that is absent or at another version
 */
export function toInstall(tools, versionOf) {
  return Object.entries(tools)
    .filter(([name, version]) => versionOf(name) !== version)
    .map(([name, version]) => `${name}@${version}`);
}

function main() {
  const specs = toInstall(TOOLS, installedVersion);
  if (specs.length) {
    const install = spawnSync("npm", ["install", "--no-save", "--no-audit", "--no-fund", "--ignore-scripts", "--prefix", toolDir, ...specs], { stdio: "inherit" });
    if (install.status !== 0) return install.status ?? 1;
  }
  const tsc = spawnSync(join(toolDir, "node_modules", ".bin", "tsc"), ["-p", join(root, "tsconfig.json")], { stdio: "inherit" });
  return tsc.status ?? 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main());
