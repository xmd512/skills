// Contribution rules the validator enforces (CONTRIBUTING.md marks them "auto"),
// and the wording of its messages: each one names the file and says what to do.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkRules, findTodos, validateRepo } from "../validate.mjs";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "../validate.mjs");
const FIRES = (skill) => `---\ntype: tool_used\ntool: Skill\ninput_match: '"skill"\\s*:\\s*"(?:[\\w-]+:)?${skill}"'\n---\n`;
const BEHAVIOUR = "---\ntype: llm\n---\nPASS if it does the thing.\nFAIL otherwise.\n";

function write(root, path, text) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

/** A repo that meets every rule: one plugin, one skill, three eval cases, a tested script. */
function repo() {
  const root = mkdtempSync(join(tmpdir(), "skills-rules-"));
  write(root, ".claude-plugin/marketplace.json", JSON.stringify({ name: "mp", owner: { name: "o" }, plugins: [{ name: "demo", source: "./plugins/demo", description: "Demo" }] }));
  write(root, "package.json", JSON.stringify({ name: "x", private: true }));
  write(root, "README.md", "# demo marketplace\n");
  write(root, "plugins/demo/.claude-plugin/plugin.json", JSON.stringify({ name: "demo" }));
  write(root, "plugins/demo/README.md", "# demo\n");
  write(root, "plugins/demo/skills/demo/SKILL.md", "---\nname: demo\ndescription: Does a thing when asked.\n---\n\n# demo\nBody\n");
  for (const c of ["fires", "behaves", "says-when-missing"]) {
    write(root, `plugins/demo/evals/${c}/prompt.md`, "---\nmax_turns: 4\n---\nDo the thing.\n");
    write(root, `plugins/demo/evals/${c}/graders/skill-used.md`, FIRES("demo"));
    write(root, `plugins/demo/evals/${c}/graders/behaviour.md`, BEHAVIOUR);
  }
  return root;
}

const has = (errors, ...parts) => errors.some((e) => parts.every((p) => e.includes(p)));

test("a repo that meets every rule passes", () => {
  const root = repo();
  assert.deepEqual(validateRepo(root), []);
  assert.deepEqual(checkRules(root), []);
  assert.deepEqual(findTodos(root), []);
});

// --- Evals ---------------------------------------------------------------

test("each skill needs three eval cases; the message says how many were found and where to add them", () => {
  const root = repo();
  rmSync(join(root, "plugins/demo/evals/behaves"), { recursive: true });
  assert.ok(has(checkRules(root), "plugins/demo/evals", "2 eval cases", "at least 3", "prompt.md"));
});

test("a plugin with two skills needs six cases, counted in nested evals/<skill>/<case>/ folders too", () => {
  const root = repo();
  write(root, "plugins/demo/skills/second/SKILL.md", "---\nname: second\ndescription: Another thing.\n---\n");
  assert.ok(has(checkRules(root), "3 eval cases", "at least 6"));
  for (const c of ["a", "b", "c"]) {
    write(root, `plugins/demo/evals/second/${c}/prompt.md`, "Do the other thing.\n");
    write(root, `plugins/demo/evals/second/${c}/graders/skill-used.md`, FIRES("second"));
  }
  assert.deepEqual(checkRules(root), []);
});

test("an eval case without a grader is reported with the folder to add one to", () => {
  const root = repo();
  rmSync(join(root, "plugins/demo/evals/behaves/graders"), { recursive: true });
  assert.ok(has(checkRules(root), "plugins/demo/evals/behaves", "graders/"));
});

test("a skill the model can invoke needs a case that checks it fires", () => {
  const root = repo();
  for (const c of ["fires", "behaves", "says-when-missing"]) rmSync(join(root, `plugins/demo/evals/${c}/graders/skill-used.md`));
  assert.ok(has(checkRules(root), "plugins/demo/evals", 'skill "demo" fires', "tool_used", "tool: Skill"));
});

test("a skill only the user can invoke is exempt from the skill-fires case", () => {
  const root = repo();
  write(root, "plugins/demo/skills/demo/SKILL.md", "---\nname: demo\ndescription: x\ndisable-model-invocation: true\n---\n");
  for (const c of ["fires", "behaves", "says-when-missing"]) rmSync(join(root, `plugins/demo/evals/${c}/graders/skill-used.md`));
  assert.deepEqual(checkRules(root), []);
});

test("saved eval results are not counted as cases", () => {
  const root = repo();
  write(root, "plugins/demo/evals/results/run-1/prompt.md", "x");
  assert.deepEqual(checkRules(root), []);
});

// --- Scripts and dependencies ---------------------------------------------

test("a skill that ships a script must ship a test for it", () => {
  const root = repo();
  write(root, "plugins/demo/skills/demo/scripts/run.mjs", "export const x = 1;\n");
  assert.ok(has(checkRules(root), "plugins/demo/skills/demo/scripts", "scripts/test/", ".test.mjs"));
  write(root, "plugins/demo/skills/demo/scripts/test/run.test.mjs", "// test\n");
  assert.deepEqual(checkRules(root), []);
});

test("every repo script has a test file of the same name", () => {
  const root = repo();
  write(root, "scripts/tool.mjs", "export const x = 1;\n");
  assert.ok(has(checkRules(root), "scripts/tool.mjs", "scripts/test/tool.test.mjs"));
  write(root, "scripts/test/tool.test.mjs", "// test\n");
  assert.deepEqual(checkRules(root), []);
});

test("package.json must not declare dependencies", () => {
  const root = repo();
  write(root, "package.json", JSON.stringify({ name: "x", devDependencies: { leftpad: "1.0.0" } }));
  assert.ok(has(checkRules(root), "package.json", "devDependencies", "leftpad", "standard library"));
});

// --- Secrets, local paths, marketing ---------------------------------------

test("a credential-shaped string is reported by file and line, without echoing it", () => {
  const root = repo();
  const token = "ghp_" + "a1B2".repeat(9);
  write(root, "plugins/demo/README.md", `# demo\n\nexport TOKEN=${token}\n`);
  const errors = checkRules(root);
  assert.ok(has(errors, "plugins/demo/README.md:3", "GitHub token"));
  assert.ok(!errors.join("\n").includes(token));
});

test("private keys and other provider keys are caught, also inside test fixtures", () => {
  const root = repo();
  write(root, "plugins/demo/skills/demo/scripts/test/fixtures/key.txt", "-----BEGIN RSA " + "PRIVATE KEY-----\n");
  write(root, "plugins/demo/skills/demo/scripts/test/x.test.mjs", `const k = "${"AKIA" + "ABCDEFGHIJKLMNOP"}";\n`);
  const errors = checkRules(root);
  assert.ok(has(errors, "fixtures/key.txt:1", "private key"));
  assert.ok(has(errors, "x.test.mjs:1", "AWS access key"));
});

test("a home-directory path is reported with the line and what to use instead", () => {
  const root = repo();
  write(root, "plugins/demo/README.md", "# demo\n\nRun it from /Users/" + "sam/dev/thing\n");
  assert.ok(has(checkRules(root), "plugins/demo/README.md:3", "local path", "placeholder"));
});

test("URLs with /home/ in them and synthetic paths in tests are not local paths", () => {
  const root = repo();
  write(root, "plugins/demo/README.md", "# demo\n\nSee https://example.com/home/page and ~/Downloads/x.csv\n");
  write(root, "plugins/demo/skills/demo/scripts/run.mjs", "export const x = 1;\n");
  write(root, "plugins/demo/skills/demo/scripts/test/run.test.mjs", 'const p = "/Users/' + 'jane/Documents";\n');
  assert.deepEqual(checkRules(root), []);
});

test("SKILL.md must not carry the built-by link; the message says where it belongs", () => {
  const root = repo();
  write(root, "plugins/demo/skills/demo/SKILL.md", "---\nname: demo\ndescription: x\nmetadata:\n  author: xavier.engineering\n---\n\nBuilt by [xavier.engineering](https://xavier.engineering).\n");
  assert.ok(has(checkRules(root), "plugins/demo/skills/demo/SKILL.md:8", "marketing", "README"));
});

test("the author in SKILL.md metadata is not marketing", () => {
  const root = repo();
  write(root, "plugins/demo/skills/demo/SKILL.md", "---\nname: demo\ndescription: x\nmetadata:\n  author: xavier.engineering\n---\n\nBody\n");
  assert.deepEqual(checkRules(root), []);
});

// --- Scaffold placeholders -------------------------------------------------

test("scaffold placeholders are listed by file and line", () => {
  const root = repo();
  write(root, "plugins/demo/README.md", "# demo\n\nTODO(new-skill): say what it does\n");
  assert.deepEqual(findTodos(root), ["plugins/demo/README.md:3"]);
});

test("the CLI warns about placeholders and exits 0, or fails with --no-todo", () => {
  const root = repo();
  write(root, "plugins/demo/README.md", "# demo\n\nTODO(new-skill): say what it does\n");
  const warn = spawnSync(process.execPath, [CLI, root], { encoding: "utf8" });
  assert.equal(warn.status, 0);
  assert.match(warn.stderr, /plugins\/demo\/README\.md:3/);
  const strict = spawnSync(process.execPath, [CLI, root, "--no-todo"], { encoding: "utf8" });
  assert.equal(strict.status, 1);
  assert.match(strict.stderr, /plugins\/demo\/README\.md:3/);
});

// --- Messages say what to fix and where ------------------------------------

test("messages use paths relative to the repo root, never the absolute path", () => {
  const root = repo();
  write(root, "plugins/demo/skills/demo/SKILL.md", "no frontmatter");
  const errors = validateRepo(root);
  assert.ok(has(errors, "plugins/demo/skills/demo/SKILL.md: missing frontmatter", "name:", "description:"));
  assert.ok(!errors.join("\n").includes(root));
});

test("a missing marketplace file says to run from the repo root", () => {
  const root = mkdtempSync(join(tmpdir(), "skills-rules-"));
  assert.ok(has(validateRepo(root), ".claude-plugin/marketplace.json", "repo root"));
});

test("broken JSON is reported with the file name, not a stack trace", () => {
  const root = repo();
  write(root, ".claude-plugin/marketplace.json", "{ nope");
  assert.ok(has(validateRepo(root), ".claude-plugin/marketplace.json", "not valid JSON"));
  const root2 = repo();
  write(root2, "plugins/demo/.claude-plugin/plugin.json", "{ nope");
  assert.ok(has(validateRepo(root2), "plugins/demo/.claude-plugin/plugin.json", "not valid JSON"));
});

test("an unlisted plugin folder comes with the entry to add; stray files are ignored", () => {
  const root = repo();
  write(root, "plugins/.DS_Store", "");
  assert.deepEqual(validateRepo(root), []);
  write(root, "plugins/extra/skills/extra/SKILL.md", "---\nname: extra\ndescription: x\n---\n");
  assert.ok(has(validateRepo(root), "plugins/extra is not listed", '"source": "./plugins/extra"', ".claude-plugin/marketplace.json"));
});

test("a plugin.json whose name differs says both names and which file to edit", () => {
  const root = repo();
  write(root, "plugins/demo/.claude-plugin/plugin.json", JSON.stringify({ name: "other" }));
  assert.ok(has(validateRepo(root), "plugins/demo/.claude-plugin/plugin.json", '"other"', '"demo"'));
});

test("a plugin folder must be named after its marketplace entry", () => {
  const root = repo();
  write(root, ".claude-plugin/marketplace.json", JSON.stringify({ name: "mp", owner: { name: "o" }, plugins: [{ name: "demo-two", source: "./plugins/demo", description: "Demo" }] }));
  assert.ok(has(validateRepo(root), 'plugin "demo-two"', 'folder is "demo"'));
});

test("a listed plugin without plugin.json, README or a skill names each missing file", () => {
  const root = repo();
  rmSync(join(root, "plugins/demo/.claude-plugin/plugin.json"));
  rmSync(join(root, "plugins/demo/README.md"));
  rmSync(join(root, "plugins/demo/skills"), { recursive: true });
  const errors = validateRepo(root);
  assert.ok(has(errors, "plugins/demo/.claude-plugin/plugin.json", "not found"));
  assert.ok(has(errors, "plugins/demo/README.md", "example run"));
  assert.ok(has(errors, "plugins/demo", "SKILL.md"));
});

test("a marketplace entry with a bad source or no description says what to write", () => {
  const root = repo();
  write(root, ".claude-plugin/marketplace.json", JSON.stringify({ name: "mp", owner: { name: "o" }, plugins: [{ name: "demo", source: "plugins/demo" }] }));
  const errors = validateRepo(root);
  assert.ok(has(errors, 'plugin "demo"', '"./plugins/demo"'));
  assert.ok(has(errors, 'plugin "demo"', "description"));
});

test("skill messages say how to fix the name, the description and unknown keys", () => {
  const root = repo();
  write(root, "plugins/demo/skills/demo/SKILL.md", `---\nname: Demo_Skill\ndescription: ${"x".repeat(1030)}\nmodel: opus\n---\n`);
  const errors = validateRepo(root);
  assert.ok(has(errors, 'rename the folder or set name: demo'));
  assert.ok(has(errors, "1030 chars (max 1024)", "references/"));
  assert.ok(has(errors, '"model"', "remove it"));
});
