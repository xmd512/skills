import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { TOOLS, toInstall } from "../typecheck.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (/** @type {string} */ file) => readFileSync(join(root, file), "utf8");

test("the type-check tools are pinned to exact versions", () => {
  for (const [name, version] of Object.entries(TOOLS)) {
    assert.match(version, /^\d+\.\d+\.\d+$/, `${name} must be pinned to an exact version, not "${version}"`);
  }
});

test("toInstall lists only tools that are missing or at another version", () => {
  const tools = { a: "1.0.0", b: "2.0.0", c: "3.0.0" };
  const installed = /** @type {Record<string, string | null>} */ ({ a: "1.0.0", b: "2.1.0", c: null });
  assert.deepEqual(toInstall(tools, (name) => installed[name] ?? null), ["b@2.0.0", "c@3.0.0"]);
  assert.deepEqual(toInstall(tools, (name) => tools[/** @type {keyof typeof tools} */ (name)]), []);
});

test("tsconfig checks JavaScript strictly and emits nothing", () => {
  const { compilerOptions, include } = JSON.parse(read("tsconfig.json"));
  assert.equal(compilerOptions.checkJs, true);
  assert.equal(compilerOptions.strict, true);
  assert.equal(compilerOptions.noEmit, true);
  for (const dir of ["scripts", "plugins", "drafts"]) {
    assert.ok(include.some((/** @type {string} */ glob) => glob.startsWith(`${dir}/`)), `tsconfig must include ${dir}/`);
  }
});

test("the type-check tools stay out of package.json and out of git", () => {
  const pkg = JSON.parse(read("package.json"));
  for (const field of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
    assert.equal(pkg[field], undefined, `package.json must not declare ${field}`);
  }
  assert.match(read(".gitignore"), /^\.typecheck\/$/m);
});

test("CI runs the type check", () => {
  assert.match(read(".github/workflows/ci.yml"), /npm run typecheck/);
});
