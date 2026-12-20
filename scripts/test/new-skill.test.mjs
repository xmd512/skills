import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkRules, findTodos, frontmatter, validateRepo } from "../validate.mjs";
import { createSkill } from "../new-skill.mjs";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "../new-skill.mjs");
const README = "# skills\n\n## Skills\n\n| Skill | What it does |\n| --- | --- |\n| [old](plugins/old) | Old thing |\n\n## Principles\n- One\n";

const made = [];
/** A temp folder outside the repo, removed when the file's tests finish. */
function tmp() {
  made.push(mkdtempSync(join(tmpdir(), "skills-new-")));
  return made.at(-1);
}
after(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** An empty marketplace laid out like this repo. */
function repo({ readme = README, marketplace } = {}) {
  const root = tmp();
  mkdirSync(join(root, ".claude-plugin"));
  mkdirSync(join(root, "plugins"));
  writeFileSync(join(root, ".claude-plugin/marketplace.json"), marketplace ?? `${JSON.stringify({ name: "mp", owner: { name: "o" }, plugins: [] }, null, 2)}\n`);
  writeFileSync(join(root, "README.md"), readme);
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "x", private: true }));
  return root;
}
const run = (root, ...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: "utf8" });
const tree = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((d) => d.isFile()).map((d) => join(d.parentPath, d.name).slice(dir.length + 1)).sort();

test("a valid name creates the plugin, the skill, a README and three eval cases", () => {
  const root = repo();
  const out = run(root, "tidy-notes");
  assert.equal(out.status, 0, out.stderr);
  const files = tree(join(root, "plugins/tidy-notes"));
  for (const f of [".claude-plugin/plugin.json", "README.md", "skills/tidy-notes/SKILL.md"]) assert.ok(files.includes(f), `missing ${f}`);
  const prompts = files.filter((f) => /^evals\/[^/]+\/prompt\.md$/.test(f));
  assert.equal(prompts.length, 3);
  for (const p of prompts) assert.ok(files.some((f) => f.startsWith(`${dirname(p)}/graders/`)), `${p} has no grader`);
  assert.equal(JSON.parse(readFileSync(join(root, "plugins/tidy-notes/.claude-plugin/plugin.json"), "utf8")).name, "tidy-notes");
  const fm = frontmatter(readFileSync(join(root, "plugins/tidy-notes/skills/tidy-notes/SKILL.md"), "utf8"));
  assert.equal(fm.name, "tidy-notes");
  assert.ok(fm.description.length > 0 && fm.description.length <= 1024);
});

test("one generated eval case checks that the skill fires", () => {
  const root = repo();
  createSkill(root, "tidy-notes");
  const graders = tree(join(root, "plugins/tidy-notes/evals")).filter((f) => f.includes("/graders/")).map((f) => readFileSync(join(root, "plugins/tidy-notes/evals", f), "utf8"));
  assert.ok(graders.some((g) => /^type: tool_used$/m.test(g) && /^tool: Skill$/m.test(g) && g.includes("tidy-notes")));
});

test("the generated skill passes the validator, with its placeholders listed as TODOs", () => {
  const root = repo();
  assert.equal(run(root, "tidy-notes").status, 0);
  assert.deepEqual(validateRepo(root), []);
  assert.deepEqual(checkRules(root), []);
  assert.ok(findTodos(root).length > 0);
  assert.ok(findTodos(root).some((t) => t.startsWith("plugins/tidy-notes/skills/tidy-notes/SKILL.md:")));
});

test("it registers the plugin in the marketplace and the README table, after the last row", () => {
  const root = repo();
  createSkill(root, "tidy-notes");
  const mp = JSON.parse(readFileSync(join(root, ".claude-plugin/marketplace.json"), "utf8"));
  assert.deepEqual(mp.plugins.map((p) => [p.name, p.source]), [["tidy-notes", "./plugins/tidy-notes"]]);
  const lines = readFileSync(join(root, "README.md"), "utf8").split("\n");
  const row = lines.findIndex((l) => l.startsWith("| [tidy-notes](plugins/tidy-notes) |"));
  assert.equal(lines[row - 1], "| [old](plugins/old) | Old thing |");
  assert.equal(lines[row + 1], "");
  assert.equal(lines[row + 2], "## Principles");
});

test("it prints the next steps, including the files it edited", () => {
  const out = run(repo(), "tidy-notes");
  assert.match(out.stdout, /Next steps/);
  assert.match(out.stdout, /TODO\(new-skill\)/);
  assert.match(out.stdout, /npm run check/);
  assert.match(out.stdout, /marketplace\.json/);
});

test("invalid names are refused with a non-zero exit and nothing is written", () => {
  for (const bad of ["Tidy_Notes", "-tidy", "tidy--notes", "tidy notes", "../escape", "a".repeat(65)]) {
    const root = repo();
    const out = run(root, bad);
    assert.notEqual(out.status, 0, `${bad} was accepted`);
    assert.match(out.stderr, /lowercase letters, digits and single hyphens/);
    assert.deepEqual(readdirSync(join(root, "plugins")), []);
    assert.equal(readFileSync(join(root, "README.md"), "utf8"), README);
  }
});

test("a missing name prints usage and exits non-zero", () => {
  const out = run(repo());
  assert.notEqual(out.status, 0);
  assert.match(out.stderr, /npm run new -- <skill-name>/);
});

test("an existing name is refused with a non-zero exit and nothing changes", () => {
  const root = repo();
  assert.equal(run(root, "tidy-notes").status, 0);
  const before = [readFileSync(join(root, ".claude-plugin/marketplace.json"), "utf8"), readFileSync(join(root, "README.md"), "utf8"), tree(join(root, "plugins"))];
  const again = run(root, "tidy-notes");
  assert.notEqual(again.status, 0);
  assert.match(again.stderr, /already exists/);
  assert.deepEqual([readFileSync(join(root, ".claude-plugin/marketplace.json"), "utf8"), readFileSync(join(root, "README.md"), "utf8"), tree(join(root, "plugins"))], before);
});

test("a name already used by a skill inside another plugin, or by a marketplace entry, is refused", () => {
  const root = repo();
  mkdirSync(join(root, "plugins/bundle/skills/tidy-notes"), { recursive: true });
  assert.throws(() => createSkill(root, "tidy-notes"), /already exists/);
  const root2 = repo({ marketplace: `${JSON.stringify({ name: "mp", owner: { name: "o" }, plugins: [{ name: "tidy-notes", source: "./elsewhere", description: "x" }] }, null, 2)}\n` });
  assert.throws(() => createSkill(root2, "tidy-notes"), /already exists/);
  assert.ok(!existsSync(join(root2, "plugins/tidy-notes")));
});

test("when the marketplace or README can't be edited safely it leaves them alone and says what to add", () => {
  const compact = JSON.stringify({ name: "mp", owner: { name: "o" }, plugins: [] });
  const root = repo({ readme: "# skills\n\nNo table here.\n", marketplace: compact });
  const out = run(root, "tidy-notes");
  assert.equal(out.status, 0, out.stderr);
  assert.equal(readFileSync(join(root, ".claude-plugin/marketplace.json"), "utf8"), compact);
  assert.equal(readFileSync(join(root, "README.md"), "utf8"), "# skills\n\nNo table here.\n");
  assert.match(out.stdout, /Add this entry to \.claude-plugin\/marketplace\.json/);
  assert.match(out.stdout, /Add this row to the skills table in README\.md/);
  assert.ok(existsSync(join(root, "plugins/tidy-notes/skills/tidy-notes/SKILL.md")));
});

test("must be run from a repo root with a marketplace", () => {
  const root = tmp();
  const out = run(root, "tidy-notes");
  assert.notEqual(out.status, 0);
  assert.match(out.stderr, /repo root/);
});
