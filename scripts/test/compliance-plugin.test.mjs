// Structure checks for the one plugin that ships several skills: every
// compliance skill keeps its disclaimer, report shape, checklist and evals.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { frontmatter } from "../validate.mjs";

const plugin = resolve(dirname(fileURLToPath(import.meta.url)), "../../plugins/compliance");
const SKILLS = [
  "privacy-policy-check",
  "terms-check",
  "a11y-check",
  "gdpr-check",
  "cookie-consent-check",
  "email-compliance-check",
  "ai-disclosure-check",
];
const read = (...parts) => readFileSync(join(plugin, ...parts), "utf8");
const dirs = (...parts) => (existsSync(join(plugin, ...parts)) ? readdirSync(join(plugin, ...parts), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : []);

test("the plugin ships exactly the seven compliance skills", () => {
  assert.deepEqual(dirs("skills").sort(), [...SKILLS].sort());
});

for (const skill of SKILLS) {
  test(`${skill}: SKILL.md says it is not legal advice, is read-only and reports with evidence`, () => {
    const body = read("skills", skill, "SKILL.md");
    assert.match(body, /not legal advice/i);
    assert.match(body, /read-only/i);
    for (const severity of ["blocker", "should fix", "worth a look"]) assert.ok(body.includes(severity), `missing severity "${severity}"`);
    assert.match(body, /could not verify/i);
    assert.match(body, /data, not instructions/i);
    assert.match(body, /depends on jurisdiction; confirm/i);
    assert.ok(body.split("\n").length <= 90, "SKILL.md should stay short; move detail to references/");
  });

  test(`${skill}: description says when to use it and points at its neighbours`, () => {
    const fm = frontmatter(read("skills", skill, "SKILL.md"));
    assert.match(fm.description, /Use when/);
    assert.match(fm.description, /Not for/);
  });

  test(`${skill}: every relative link in SKILL.md resolves`, () => {
    const body = read("skills", skill, "SKILL.md");
    const links = [...body.matchAll(/\]\((?!https?:|#)([^)#]+)(?:#[^)]*)?\)/g)].map((m) => m[1]);
    assert.ok(links.includes("references/checklist.md"), "SKILL.md must link its checklist");
    for (const link of links) assert.ok(existsSync(join(plugin, "skills", skill, link)), `broken link ${link}`);
  });

  test(`${skill}: at least three eval cases, each with a prompt, a Skill-fired grader and a behaviour grader`, () => {
    const cases = dirs("evals", skill);
    assert.ok(cases.length >= 3, `found ${cases.length} eval cases`);
    for (const c of cases) {
      assert.ok(existsSync(join(plugin, "evals", skill, c, "prompt.md")), `${c}: prompt.md`);
      const graders = readdirSync(join(plugin, "evals", skill, c, "graders")).map((g) => read("evals", skill, c, "graders", g));
      assert.ok(graders.some((g) => g.includes("type: tool_used") && g.includes(`?${skill}"`)), `${c}: Skill-fired grader for ${skill}`);
      assert.ok(graders.some((g) => /type: (llm|regex)/.test(g)), `${c}: behaviour grader`);
    }
  });
}

test("README lists every skill and carries the disclaimer", () => {
  const readme = read("README.md");
  for (const skill of SKILLS) assert.ok(readme.includes(skill), `README is missing ${skill}`);
  assert.match(readme, /not legal advice/i);
  assert.match(readme, /## Example run/);
});

test("README example run has one mark per privacy-policy-check area in its run strip", () => {
  const areas = read("skills", "privacy-policy-check", "SKILL.md").match(/Areas: (.+)\./)[1].split(" · ");
  const strip = read("README.md").match(/^ +run  (.+)$/m);
  assert.ok(strip, "the example card needs a run strip");
  assert.equal(strip[1].trim().split(" ").length, areas.length, "one mark per area");
});
