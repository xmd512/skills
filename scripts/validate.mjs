#!/usr/bin/env node
// Validates the marketplace and every skill against the open Agent Skills spec
// (agentskills.io): portable names and descriptions, frontmatter keys the spec
// allows, and marketplace entries that point at real plugins. Also enforces the
// contribution rules in CONTRIBUTING.md that can be checked mechanically.
//
// Usage: node scripts/validate.mjs [repo-root] [--no-todo]
// Every message names a file relative to the repo root and says what to change.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, basename, dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const NAME_RULE = "1-64 lowercase letters, digits and single hyphens";
/** Placeholder text written by scripts/new-skill.mjs. CI refuses it (`--no-todo`). */
export const TODO_MARKER = "TODO(new-skill)";

const MARKETPLACE = ".claude-plugin/marketplace.json";
const SPEC_KEYS = new Set(["name", "description", "license", "compatibility", "metadata", "allowed-tools"]);
// Claude Code extension, allowed so a skill that merges or deletes can require the user to type it.
// Other agents ignore keys they don't know.
const EXTENSION_KEYS = new Set(["disable-model-invocation"]);
const EVAL_CASES_PER_SKILL = 3;
/** @type {(keyof PackageJson)[]} */
const DEPENDENCY_FIELDS = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];
// Not part of the published repo: VCS and install folders, machine-local config.
const SKIP = new Set([".git", "node_modules", ".worktrees", ".claude", ".mcp.json", ".DS_Store"]);
// Saved eval results (gitignored as **/evals/results/). Only there: a plugin or skill may be named "results".
/** @type {(dir: string, f: string) => boolean} */
const isSavedResults = (dir, f) => f === "results" && basename(dir) === "evals";
const MAX_SCAN_BYTES = 1_000_000;

// Credential shapes that are specific enough not to match ordinary prose or code.
/** @type {[string, RegExp][]} */
const SECRETS = [
  ["an Anthropic API key", /sk-ant-[A-Za-z0-9_-]{20,}/],
  ["a GitHub token", /gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{22,}/],
  ["an AWS access key", /(?<![A-Z0-9])AKIA[0-9A-Z]{16}(?![A-Z0-9])/],
  ["a Slack token", /xox[abprs]-[0-9]{6,}-[A-Za-z0-9-]+/],
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];
// A home directory with a user name in it. `/home/` inside a URL is not one.
const LOCAL_PATH = /(?<![\w.-])(?:\/Users\/|\/home\/|[A-Za-z]:\\Users\\)[A-Za-z0-9._-]+/;
const MARKETING = /xavier\.engineering/i;

/** Frontmatter keys and their values, all read as strings. @typedef {Record<string, string | undefined>} Frontmatter */
/** @typedef {{ name?: string, source?: string, description?: string }} MarketplaceEntry */
/** @typedef {{ name?: string, owner?: { name?: string }, plugins?: MarketplaceEntry[] }} Marketplace */
/** @typedef {{ name?: string }} PluginManifest */
/** @typedef {Partial<Record<"dependencies" | "devDependencies" | "peerDependencies" | "optionalDependencies", Record<string, string>>>} PackageJson */
/** @typedef {{ name: string, dir: string, file: string, text: string, userInvokedOnly: boolean }} Skill */

/** @type {(root: string, path: string) => string} */
const rel = (root, path) => relative(root, path).split(sep).join("/") || ".";
/** @type {(path: string) => boolean} */
const isDir = (path) => existsSync(path) && statSync(path).isDirectory();
/** @type {(dir: string) => string[]} */
const subdirs = (dir) => (isDir(dir) ? readdirSync(dir).filter((f) => isDir(join(dir, f))) : []);
/** @type {(dir: string) => string[]} */
const files = (dir) => (isDir(dir) ? readdirSync(dir).filter((f) => !isDir(join(dir, f))) : []);
/** @type {(dir: string) => string[]} */
const walk = (dir) => readdirSync(dir).flatMap((f) => (SKIP.has(f) || isSavedResults(dir, f) ? [] : isDir(join(dir, f)) ? walk(join(dir, f)) : [join(dir, f)]));
/** @type {(n: number, word: string) => string} */
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * Minimal frontmatter reader: `key: value` lines between the first two `---`.
 * @param {string} text
 * @returns {Frontmatter | null}
 */
export function frontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return null;
  /** @type {Frontmatter} */
  const out = {};
  /** @type {string | null} */
  let current = null;
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (kv) {
      current = kv[1];
      out[current] = kv[2].replace(/^["']|["']$/g, "");
    } else if (current && /^\s+/.test(line)) {
      out[current] = `${out[current]} ${line.trim()}`.trim();
    }
  }
  return out;
}

/**
 * Spec checks for one SKILL.md. Pass `root` to report the path relative to it.
 * @param {string} file
 * @param {string} [root]
 * @returns {string[]}
 */
export function checkSkill(file, root) {
  const errors = [];
  const at = root ? rel(root, file) : file;
  const fm = frontmatter(readFileSync(file, "utf8"));
  const dir = basename(dirname(file));
  if (!fm) return [`${at}: missing frontmatter. Start the file with a --- block that has name: ${dir} and description: <what it does and when to use it>, closed by ---`];
  if (!fm.name) errors.push(`${at}: name is required. Add name: ${dir} to the frontmatter`);
  else {
    if (!NAME.test(fm.name) || fm.name.length > 64) errors.push(`${at}: name "${fm.name}" must be ${NAME_RULE}`);
    if (fm.name !== dir) errors.push(`${at}: name "${fm.name}" must match its folder "${dir}"; rename the folder or set name: ${dir}`);
  }
  if (!fm.description) errors.push(`${at}: description is required. Say what the skill does and when to use it`);
  else if (fm.description.length > 1024) errors.push(`${at}: description is ${fm.description.length} chars (max 1024). Shorten it and move detail to references/`);
  for (const key of Object.keys(fm)) if (!SPEC_KEYS.has(key) && !EXTENSION_KEYS.has(key)) errors.push(`${at}: "${key}" is not an Agent Skills spec key; remove it (allowed: ${[...SPEC_KEYS, ...EXTENSION_KEYS].join(", ")})`);
  if (fm.compatibility && fm.compatibility.length > 500) errors.push(`${at}: compatibility is ${fm.compatibility.length} chars (max 500). Shorten it`);
  return errors;
}

/**
 * The parsed file, or null after adding a message to `errors`. The caller names the shape it expects.
 * @template T
 * @param {string} file
 * @param {string} at
 * @param {string[]} errors
 * @returns {T | null}
 */
function readJson(file, at, errors) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    errors.push(`${at}: not valid JSON (${/** @type {Error} */ (error).message})`);
    return null;
  }
}

/**
 * Structure and spec checks: the marketplace, each plugin it lists and every SKILL.md.
 * @param {string} root
 * @returns {string[]}
 */
export function validateRepo(root) {
  /** @type {string[]} */
  const errors = [];
  const mpFile = join(root, MARKETPLACE);
  if (!existsSync(mpFile)) return [`${MARKETPLACE}: not found. Run the validator from the repo root, or pass the repo root as its first argument`];
  /** @type {Marketplace | null} */
  const mp = readJson(mpFile, MARKETPLACE, errors);
  if (!mp) return errors;
  if (!mp.name || !NAME.test(mp.name)) errors.push(`${MARKETPLACE}: marketplace name "${mp.name}" is invalid; use ${NAME_RULE}`);
  if (!mp.owner?.name) errors.push(`${MARKETPLACE}: owner.name is required`);
  const listed = new Set();
  for (const p of mp.plugins ?? []) {
    const who = `${MARKETPLACE}: plugin "${p.name}"`;
    if (!p.source?.startsWith("./")) errors.push(`${who}: source must start with ./ (write "source": "./plugins/${p.name}")`);
    if (!p.description) errors.push(`${who}: description is required. Add one sentence on what the plugin does`);
    const dir = join(root, p.source ?? "");
    const at = rel(root, dir);
    const manifest = join(dir, ".claude-plugin/plugin.json");
    if (p.source?.startsWith("./") && basename(dir) !== p.name) errors.push(`${who}: its folder is "${basename(dir)}"; the folder, the entry name and plugin.json name must be the same. Rename one of them`);
    if (!existsSync(manifest)) errors.push(`${at}/.claude-plugin/plugin.json: not found. Create it with at least {"name": "${p.name}"}`);
    else {
      const name = /** @type {PluginManifest | null} */ (readJson(manifest, `${at}/.claude-plugin/plugin.json`, errors))?.name;
      if (name !== undefined && name !== p.name) errors.push(`${at}/.claude-plugin/plugin.json: name "${name}" must equal the marketplace entry name "${p.name}"; change one of them`);
    }
    if (!existsSync(join(dir, "README.md"))) errors.push(`${at}/README.md: README.md is required. Say what the skill does, how to install it, and show an example run`);
    if (isDir(dir) && !subdirs(join(dir, "skills")).some((s) => existsSync(join(dir, "skills", s, "SKILL.md")))) errors.push(`${at}: no skill found. Add ${at}/skills/<skill-name>/SKILL.md`);
    listed.add(resolve(dir));
  }
  const pluginsDir = join(root, "plugins");
  for (const d of subdirs(pluginsDir)) {
    if (!listed.has(resolve(pluginsDir, d))) errors.push(`plugins/${d} is not listed in marketplace.json. Add { "name": "${d}", "source": "./plugins/${d}", "description": "..." } to "plugins" in ${MARKETPLACE}`);
  }
  if (isDir(pluginsDir)) for (const f of walk(pluginsDir)) if (basename(f) === "SKILL.md") errors.push(...checkSkill(f, root));
  return errors;
}

/**
 * Folders under `evals/` that hold a prompt.md, at any depth (`evals/<case>/` or `evals/<skill>/<case>/`).
 * @param {string} evalsDir
 * @returns {string[]}
 */
function evalCases(evalsDir) {
  if (!isDir(evalsDir)) return [];
  return walk(evalsDir).filter((f) => basename(f) === "prompt.md").map(dirname);
}

/**
 * Missing graders in `cases`, and whether one of them checks that `skill` fires.
 * @param {string} root
 * @param {string} at
 * @param {string[]} cases
 * @param {Skill} skill
 * @returns {string[]}
 */
function checkCases(root, at, cases, skill) {
  const errors = [];
  const graders = [];
  for (const c of cases) {
    const own = files(join(c, "graders")).filter((f) => f.endsWith(".md"));
    if (!own.length) errors.push(`${rel(root, c)}: no grader. Add at least one ${rel(root, c)}/graders/<name>.md (type: llm, regex or tool_used)`);
    graders.push(...own.map((f) => readFileSync(join(c, "graders", f), "utf8")));
  }
  const fires = graders.some((g) => /^type:\s*tool_used\s*$/m.test(g) && /^tool:\s*Skill\s*$/m.test(g) && g.includes(skill.name));
  if (!skill.userInvokedOnly && !fires) errors.push(`${at}: no eval case checks that skill "${skill.name}" fires. Add a grader with type: tool_used, tool: Skill and an input_match that names ${skill.name} (copy a graders/skill-used.md from another plugin)`);
  return errors;
}

/**
 * A plugin with one skill keeps its cases anywhere under `evals/`. A plugin that groups
 * several keeps each skill's cases in `evals/<skill>/`, and each skill is counted on its own.
 * @param {string} root
 * @param {string} pluginDir
 * @param {Skill[]} skills
 * @returns {string[]}
 */
function checkEvals(root, pluginDir, skills) {
  const evals = `${rel(root, pluginDir)}/evals`;
  /** @type {(at: string, found: number) => string} */
  const short = (at, found) => `${at}: ${plural(found, "eval case")} found, need at least ${EVAL_CASES_PER_SKILL}. Add ${at}/<case>/prompt.md with graders in ${at}/<case>/graders/*.md`;
  if (skills.length <= 1) {
    const cases = evalCases(join(pluginDir, "evals"));
    return [...(cases.length < EVAL_CASES_PER_SKILL ? [short(evals, cases.length)] : []), ...(skills.length ? checkCases(root, evals, cases, skills[0]) : [])];
  }
  return skills.flatMap((skill) => {
    const at = `${evals}/${skill.name}`;
    const cases = evalCases(join(pluginDir, "evals", skill.name));
    return [...(cases.length < EVAL_CASES_PER_SKILL ? [short(at, cases.length)] : []), ...checkCases(root, at, cases, skill)];
  });
}

/**
 * @param {string} root
 * @param {string} pluginDir
 * @returns {string[]}
 */
function checkPlugin(root, pluginDir) {
  /** @type {string[]} */
  const errors = [];
  const skills = subdirs(join(pluginDir, "skills"))
    .filter((s) => existsSync(join(pluginDir, "skills", s, "SKILL.md")))
    .map((name) => {
      const file = join(pluginDir, "skills", name, "SKILL.md");
      const text = readFileSync(file, "utf8");
      return { name, dir: dirname(file), file, text, userInvokedOnly: frontmatter(text)?.["disable-model-invocation"] === "true" };
    });
  errors.push(...checkEvals(root, pluginDir, skills));
  for (const skill of skills) {
    const scripts = join(skill.dir, "scripts");
    const tests = files(join(scripts, "test")).filter((f) => f.endsWith(".test.mjs"));
    if (files(scripts).length && !tests.length) errors.push(`${rel(root, scripts)}: scripts without a test. Add ${rel(root, scripts)}/test/<name>.test.mjs (node:test); npm test picks it up`);
    const bodyStart = skill.text.match(/^---\n[\s\S]*?\n---\n/)?.[0].split("\n").length ?? 1;
    skill.text.split("\n").forEach((line, i) => {
      if (i + 1 >= bodyStart && MARKETING.test(line)) errors.push(`${rel(root, skill.file)}:${i + 1}: marketing in SKILL.md. Remove the xavier.engineering mention; the one "built by" link belongs in the plugin README`);
    });
  }
  return errors;
}

/**
 * @param {string} root
 * @returns {string[]}
 */
function checkScriptsAndDependencies(root) {
  /** @type {string[]} */
  const errors = [];
  for (const f of files(join(root, "scripts")).filter((f) => f.endsWith(".mjs"))) {
    const testFile = `scripts/test/${f.replace(/\.mjs$/, ".test.mjs")}`;
    if (!existsSync(join(root, testFile))) errors.push(`scripts/${f}: no test. Add ${testFile} (node:test)`);
  }
  const pkgFile = join(root, "package.json");
  /** @type {PackageJson | null} */
  const pkg = existsSync(pkgFile) ? readJson(pkgFile, "package.json", errors) : null;
  for (const field of DEPENDENCY_FIELDS) {
    const names = Object.keys(pkg?.[field] ?? {});
    if (names.length) errors.push(`package.json: ${field} lists ${names.join(", ")}. This repo uses the Node standard library only; remove it, or open an issue to discuss the dependency first`);
  }
  return errors;
}

/**
 * Secrets anywhere, and home-directory paths outside test folders (tests may use synthetic ones).
 * @param {string} root
 * @returns {string[]}
 */
function checkContent(root) {
  /** @type {string[]} */
  const errors = [];
  for (const file of walk(root)) {
    if (statSync(file).size > MAX_SCAN_BYTES) continue;
    const text = readFileSync(file, "utf8");
    if (text.includes("\0")) continue;
    const at = rel(root, file);
    const inTest = at.split("/").includes("test");
    text.split("\n").forEach((line, i) => {
      for (const [kind, pattern] of SECRETS) if (pattern.test(line)) errors.push(`${at}:${i + 1}: looks like ${kind}. Remove it, rotate it if it was real, and use an obvious placeholder such as <token>`);
      const path = inTest ? null : line.match(LOCAL_PATH)?.[0];
      if (path) errors.push(`${at}:${i + 1}: local path "${path}". Use a relative path, ~ or a placeholder such as <repo>`);
    });
  }
  return errors;
}

/**
 * Contribution rules that can be checked mechanically (marked "auto" in CONTRIBUTING.md).
 * @param {string} root
 * @returns {string[]}
 */
export function checkRules(root) {
  const pluginsDir = join(root, "plugins");
  return [...subdirs(pluginsDir).flatMap((d) => checkPlugin(root, join(pluginsDir, d))), ...checkScriptsAndDependencies(root), ...checkContent(root)];
}

/**
 * `file:line` of every scaffold placeholder left in the plugins, the README and the marketplace.
 * @param {string} root
 * @returns {string[]}
 */
export function findTodos(root) {
  const pluginsDir = join(root, "plugins");
  const candidates = [...(isDir(pluginsDir) ? walk(pluginsDir) : []), join(root, "README.md"), join(root, MARKETPLACE)];
  return candidates.filter(existsSync).flatMap((file) => {
    const lines = readFileSync(file, "utf8").split("\n");
    return lines.flatMap((line, i) => (line.includes(TODO_MARKER) ? [`${rel(root, file)}:${i + 1}`] : []));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const noTodo = args.includes("--no-todo");
  const root = resolve(args.find((a) => !a.startsWith("--")) ?? process.cwd());
  const errors = [...validateRepo(root), ...checkRules(root)];
  const todos = findTodos(root).map((t) => `${t}: ${TODO_MARKER} placeholder left by the scaffold. Replace it with real content`);
  if (noTodo) errors.push(...todos);
  else if (todos.length) console.error(todos.map((t) => `! ${t}`).join("\n"));
  if (errors.length) {
    console.error(errors.map((e) => `✗ ${e}`).join("\n"));
    console.error(`\n${plural(errors.length, "problem")}. Rules and how to fix them: CONTRIBUTING.md`);
    process.exit(1);
  }
  console.log(todos.length && !noTodo ? `✔ skills and marketplace are valid (${plural(todos.length, "placeholder")} to fill in before opening a PR)` : "✔ skills and marketplace are valid");
}
