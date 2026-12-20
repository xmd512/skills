#!/usr/bin/env node
// Validates the marketplace and every skill against the open Agent Skills spec
// (agentskills.io): portable names and descriptions, frontmatter keys the spec
// allows, and marketplace entries that point at real plugins.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SPEC_KEYS = new Set(["name", "description", "license", "compatibility", "metadata", "allowed-tools"]);
// Claude Code extension, allowed so a skill that merges or deletes can require the user to type it.
// Other agents ignore keys they don't know.
const EXTENSION_KEYS = new Set(["disable-model-invocation"]);

/** Minimal frontmatter reader: `key: value` lines between the first two `---`. */
export function frontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return null;
  const out = {};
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

export function checkSkill(file) {
  const errors = [];
  const fm = frontmatter(readFileSync(file, "utf8"));
  const dir = basename(dirname(file));
  if (!fm) return [`${file}: missing frontmatter`];
  if (!fm.name) errors.push(`${file}: name is required`);
  else {
    if (!NAME.test(fm.name) || fm.name.length > 64) errors.push(`${file}: name "${fm.name}" must be 1-64 lowercase letters, digits and single hyphens`);
    if (fm.name !== dir) errors.push(`${file}: name "${fm.name}" must match its folder "${dir}"`);
  }
  if (!fm.description) errors.push(`${file}: description is required`);
  else if (fm.description.length > 1024) errors.push(`${file}: description is ${fm.description.length} chars (max 1024)`);
  for (const key of Object.keys(fm)) if (!SPEC_KEYS.has(key) && !EXTENSION_KEYS.has(key)) errors.push(`${file}: "${key}" is not an Agent Skills spec key (allowed: ${[...SPEC_KEYS, ...EXTENSION_KEYS].join(", ")})`);
  if (fm.compatibility && fm.compatibility.length > 500) errors.push(`${file}: compatibility is over 500 chars`);
  return errors;
}

const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));

export function validateRepo(root) {
  const errors = [];
  const mpFile = join(root, ".claude-plugin/marketplace.json");
  if (!existsSync(mpFile)) return [`missing ${mpFile}`];
  const mp = JSON.parse(readFileSync(mpFile, "utf8"));
  if (!mp.name || !NAME.test(mp.name)) errors.push(`marketplace name "${mp.name}" is invalid`);
  if (!mp.owner?.name) errors.push("marketplace owner.name is required");
  const listed = new Set();
  for (const p of mp.plugins ?? []) {
    if (!p.source?.startsWith("./")) errors.push(`plugin ${p.name}: source must start with ./`);
    const dir = join(root, p.source ?? "");
    const manifest = join(dir, ".claude-plugin/plugin.json");
    if (!existsSync(manifest)) errors.push(`plugin ${p.name}: ${manifest} not found`);
    else if (JSON.parse(readFileSync(manifest, "utf8")).name !== p.name) errors.push(`plugin ${p.name}: plugin.json name differs`);
    if (!existsSync(join(dir, "README.md"))) errors.push(`plugin ${p.name}: README.md is required`);
    if (!p.description) errors.push(`plugin ${p.name}: description is required`);
    listed.add(resolve(dir));
  }
  const pluginsDir = join(root, "plugins");
  if (existsSync(pluginsDir)) {
    for (const d of readdirSync(pluginsDir)) if (!listed.has(resolve(pluginsDir, d))) errors.push(`plugins/${d} is not listed in marketplace.json`);
    for (const f of walk(pluginsDir)) if (basename(f) === "SKILL.md") errors.push(...checkSkill(f));
  }
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const errors = validateRepo(process.argv[2] ?? process.cwd());
  if (errors.length) {
    console.error(errors.map((e) => `✗ ${e}`).join("\n"));
    process.exit(1);
  }
  console.log("✔ skills and marketplace are valid");
}
