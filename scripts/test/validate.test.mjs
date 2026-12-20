import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkSkill, frontmatter, validateRepo } from "../validate.mjs";

function repo(skillMd, { listed = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), "skills-"));
  mkdirSync(join(root, ".claude-plugin"));
  mkdirSync(join(root, "plugins/demo/.claude-plugin"), { recursive: true });
  mkdirSync(join(root, "plugins/demo/skills/demo"), { recursive: true });
  writeFileSync(join(root, "plugins/demo/.claude-plugin/plugin.json"), JSON.stringify({ name: "demo" }));
  writeFileSync(join(root, "plugins/demo/README.md"), "# demo");
  writeFileSync(join(root, "plugins/demo/skills/demo/SKILL.md"), skillMd);
  const plugins = listed ? [{ name: "demo", source: "./plugins/demo", description: "Demo" }] : [];
  writeFileSync(join(root, ".claude-plugin/marketplace.json"), JSON.stringify({ name: "mp", owner: { name: "o" }, plugins }));
  return root;
}

test("a well-formed skill and marketplace pass", () => {
  assert.deepEqual(validateRepo(repo("---\nname: demo\ndescription: Does a thing when asked.\n---\n\nBody")), []);
});

test("names must be portable and match the folder", () => {
  const errs = validateRepo(repo("---\nname: Demo_Skill\ndescription: x\n---\n"));
  assert.ok(errs.some((e) => e.includes("lowercase")));
  assert.ok(errs.some((e) => e.includes("must match its folder")));
});

test("descriptions are required and capped at 1024 characters", () => {
  assert.ok(validateRepo(repo("---\nname: demo\n---\n")).some((e) => e.includes("description is required")));
  assert.ok(validateRepo(repo(`---\nname: demo\ndescription: ${"x".repeat(1025)}\n---\n`)).some((e) => e.includes("max 1024")));
});

test("non-spec frontmatter keys are flagged so skills stay portable", () => {
  assert.ok(validateRepo(repo("---\nname: demo\ndescription: x\nmodel: opus\n---\n")).some((e) => e.includes('"model"')));
});

test("every plugin folder must be listed in the marketplace", () => {
  assert.ok(validateRepo(repo("---\nname: demo\ndescription: x\n---\n", { listed: false })).some((e) => e.includes("not listed")));
});

test("frontmatter reader joins folded lines", () => {
  assert.deepEqual(frontmatter("---\nname: a\ndescription: one\n  two\n---\n"), { name: "a", description: "one two" });
});

test("checkSkill reports missing frontmatter", () => {
  const root = repo("no frontmatter");
  assert.match(checkSkill(join(root, "plugins/demo/skills/demo/SKILL.md"))[0], /missing frontmatter/);
});

test("the one Claude Code extension key is allowed, other unknown keys are not", () => {
  assert.deepEqual(validateRepo(repo("---\nname: demo\ndescription: x\ndisable-model-invocation: true\n---\n")), []);
  assert.ok(validateRepo(repo("---\nname: demo\ndescription: x\nmodel: big\n---\n")).some((e) => e.includes('"model"')));
});

test("a plugin may ship several skills; each one is checked against its own folder", () => {
  const root = repo("---\nname: demo\ndescription: x\n---\n");
  mkdirSync(join(root, "plugins/demo/skills/second"), { recursive: true });
  writeFileSync(join(root, "plugins/demo/skills/second/SKILL.md"), "---\nname: second\ndescription: y\n---\n");
  assert.deepEqual(validateRepo(root), []);
  mkdirSync(join(root, "plugins/demo/skills/third"), { recursive: true });
  writeFileSync(join(root, "plugins/demo/skills/third/SKILL.md"), "---\nname: other\ndescription: z\n---\n");
  assert.ok(validateRepo(root).some((e) => e.includes('must match its folder "third"')));
});
