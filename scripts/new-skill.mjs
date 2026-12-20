#!/usr/bin/env node
// Scaffolds a new skill as its own plugin: `npm run new -- <skill-name>`.
// Writes plugins/<name>/ (plugin.json, README, SKILL.md, three eval cases) and
// registers it in the marketplace and the README table when that can be done
// without reformatting them. Everything it writes passes scripts/validate.mjs;
// the parts to fill in are marked TODO(new-skill), which CI refuses.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NAME, NAME_RULE, TODO_MARKER } from "./validate.mjs";

const MARKETPLACE = ".claude-plugin/marketplace.json";
const USAGE = "Usage: npm run new -- <skill-name>   (for example: npm run new -- changelog-check)";
/** @typedef {{ name: string, source: string, description: string, category: string, keywords: string[] }} MarketplaceEntry */
/**
 * What createSkill wrote, and what it could register without reformatting a file.
 * @typedef {object} Scaffold
 * @property {string[]} created
 * @property {MarketplaceEntry} entry
 * @property {string} row
 * @property {{ marketplace: boolean, readme: boolean }} registered
 */

/** @type {(text: string) => string} */
const todo = (text) => `${TODO_MARKER}: ${text}`;

/**
 * @param {string} name
 * @returns {Record<string, string>} file contents by path inside the plugin
 */
function templates(name) {
  const skillUsed = `---\ntype: tool_used\ntool: Skill\ninput_match: '"skill"\\s*:\\s*"(?:[\\w-]+:)?${name}"'\n---\n`;
  /** @type {(text: string) => string} */
  const prompt = (text) => `---\nmax_turns: 8\nallowed_tools: [Skill, Read, Glob, Grep]\n---\n${text}\n`;
  /** @type {(pass: string, fail: string) => string} */
  const llm = (pass, fail) => `---\ntype: llm\n---\nPASS if ${pass}\nFAIL if ${fail}\n`;
  return {
    ".claude-plugin/plugin.json": `${JSON.stringify(
      {
        name,
        version: "0.1.0",
        description: todo("one sentence on what the skill does."),
        author: { name: todo("your name or organisation") },
        repository: "https://github.com/xmd512/skills",
        license: "MIT",
        keywords: [],
      },
      null,
      2,
    )}\n`,
    "README.md": `# ${name}

${todo("two or three sentences: what it does, for whom, and what it never does.")}

## Install
\`\`\`bash
claude plugin marketplace add xmd512/skills
claude plugin install ${name}@xavier-engineering
\`\`\`

## Use
- ${todo('a request, in a user\'s words, that should trigger the skill, such as "..."')}

## Example run
${todo("paste a real run (prompt and output). Use synthetic data and say that it is synthetic.")}

## Guard rails
${todo("what it reads, what it never writes or sends, and what it asks before doing.")}

MIT
`,
    [`skills/${name}/SKILL.md`]: `---
name: ${name}
description: ${todo("what the skill does, then when to use it (the requests and file types that should trigger it). Max 1024 characters.")}
license: MIT
---

# ${name}

${todo("one paragraph: the job, and the rule the agent must never break while doing it.")}

## 1. Gather
${todo("what to read and where to find it. Read-only: ask before any write or send, and say exactly what will happen.")}

## 2. Do the work
${todo("numbered steps. Keep this file short; put long checklists and tables in references/*.md and link them.")}

## 3. Report
${todo("the output format. Every claim comes from what was read; when something is missing, say so instead of guessing.")}
`,
    "evals/fires-on-a-plain-request/prompt.md": prompt(todo(`a realistic request that should make the agent load ${name}, without naming the skill. Rename this folder if a better name fits.`)),
    "evals/fires-on-a-plain-request/graders/skill-used.md": skillUsed,
    "evals/main-behaviour/prompt.md": prompt(todo("a request with everything the skill needs inline (paste small synthetic input). Rename this folder after the behaviour it checks.")),
    "evals/main-behaviour/graders/skill-used.md": skillUsed,
    "evals/main-behaviour/graders/behaviour.md": llm(todo("the response contains <the specific result a correct run must produce>."), todo("<the specific mistake a wrong run would make>.")),
    "evals/says-what-is-missing/prompt.md": prompt(todo("a request where something the skill needs is missing or ambiguous. Rename this folder after the behaviour it checks.")),
    "evals/says-what-is-missing/graders/skill-used.md": skillUsed,
    "evals/says-what-is-missing/graders/behaviour.md": llm(todo("the response names what is missing and does not guess."), todo("it invents the missing data or acts without asking.")),
  };
}

/**
 * Why `name` can't be used in this repo, or null when it can.
 * @param {string} root
 * @param {string} name
 * @returns {string | null}
 */
function refusal(root, name) {
  if (typeof name !== "string" || !NAME.test(name) || name.length > 64) return `"${name}" is not a valid skill name: use ${NAME_RULE} (for example changelog-check)`;
  if (!existsSync(join(root, MARKETPLACE))) return `${MARKETPLACE} not found: run this from the repo root`;
  const plugins = join(root, "plugins");
  if (existsSync(join(plugins, name))) return `plugins/${name} already exists; pick another name or edit that plugin`;
  const owner = existsSync(plugins) ? readdirSync(plugins).find((p) => existsSync(join(plugins, p, "skills", name))) : undefined;
  if (owner) return `a skill named ${name} already exists in plugins/${owner}; pick another name`;
  return null;
}

/**
 * Adds the marketplace entry, unless writing the file back would reformat it.
 * @param {string} root
 * @param {MarketplaceEntry} entry
 * @returns {boolean}
 */
function registerInMarketplace(root, entry) {
  const file = join(root, MARKETPLACE);
  const text = readFileSync(file, "utf8");
  /** @type {{ plugins?: unknown }} */
  const marketplace = JSON.parse(text);
  if (!Array.isArray(marketplace.plugins) || `${JSON.stringify(marketplace, null, 2)}\n` !== text) return false;
  marketplace.plugins.push(entry);
  writeFileSync(file, `${JSON.stringify(marketplace, null, 2)}\n`);
  return true;
}

/**
 * Adds a row after the last row of the table under "## Skills", when there is one.
 * @param {string} root
 * @param {string} row
 * @returns {boolean}
 */
function registerInReadme(root, row) {
  const file = join(root, "README.md");
  if (!existsSync(file)) return false;
  const lines = readFileSync(file, "utf8").split("\n");
  const heading = lines.findIndex((l) => /^##\s+Skills\s*$/.test(l));
  if (heading === -1) return false;
  let last = -1;
  for (let i = heading + 1; i < lines.length && !lines[i].startsWith("#"); i += 1) {
    if (lines[i].startsWith("|")) last = i;
    else if (last !== -1) break;
  }
  if (last === -1) return false;
  lines.splice(last + 1, 0, row);
  writeFileSync(file, lines.join("\n"));
  return true;
}

/**
 * Creates plugins/<name>/ under `root` and registers it. Throws, before writing
 * anything, when the name is invalid or taken.
 * @param {string} root
 * @param {string} name
 * @returns {Scaffold}
 */
export function createSkill(root, name) {
  const why = refusal(root, name);
  if (why) throw new Error(why);
  const marketplaceNames = (JSON.parse(readFileSync(join(root, MARKETPLACE), "utf8")).plugins ?? []).map((/** @type {{ name?: unknown }} */ p) => p.name);
  if (marketplaceNames.includes(name)) throw new Error(`a plugin named ${name} already exists in ${MARKETPLACE}; pick another name`);

  const created = [];
  for (const [path, text] of Object.entries(templates(name))) {
    const file = join(root, "plugins", name, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text, { flag: "wx" });
    created.push(`plugins/${name}/${path}`);
  }
  const entry = { name, source: `./plugins/${name}`, description: todo("one sentence on what the skill does."), category: todo("one word, such as workflow, web, security or finance"), keywords: [] };
  const row = `| [${name}](plugins/${name}) | ${todo("one line on what it does")} |`;
  return { created, entry, row, registered: { marketplace: registerInMarketplace(root, entry), readme: registerInReadme(root, row) } };
}

/**
 * @param {string} name
 * @param {Scaffold} scaffold
 * @returns {string}
 */
function nextSteps(name, { created, entry, row, registered }) {
  const steps = [
    `Write the eval cases first: plugins/${name}/evals/*/prompt.md and graders/*.md.`,
    `Write the skill: plugins/${name}/skills/${name}/SKILL.md (detail goes in references/*.md).`,
    `Fill in plugins/${name}/README.md with a real example run, and plugins/${name}/.claude-plugin/plugin.json.`,
    registered.marketplace ? `Complete the entry added to ${MARKETPLACE} (description, category, keywords).` : `Add this entry to ${MARKETPLACE} under "plugins":\n${JSON.stringify(entry, null, 2)}`,
    registered.readme ? "Complete the row added to the skills table in README.md." : `Add this row to the skills table in README.md:\n${row}`,
    `Replace every ${TODO_MARKER} (CI fails while any is left): grep -rn "${TODO_MARKER}" plugins/${name} README.md ${MARKETPLACE}`,
    "Run the checks: npm run check && claude plugin validate --strict .",
    `Run the evals (uses your own Claude credential): claude plugin eval plugins/${name}`,
  ];
  return [`Created ${created.length} files in plugins/${name}/`, ...created.map((f) => `  ${f}`), "", "Next steps (details: CONTRIBUTING.md)", ...steps.map((s, i) => `${i + 1}. ${s}`)].join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [name, ...rest] = process.argv.slice(2);
  if (!name || rest.length || name.startsWith("--")) {
    console.error(USAGE);
    process.exit(2);
  }
  try {
    console.log(nextSteps(name, createSkill(process.cwd(), name)));
  } catch (error) {
    console.error(`✗ ${/** @type {Error} */ (error).message}`);
    process.exit(1);
  }
}
