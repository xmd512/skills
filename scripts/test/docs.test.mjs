// The contributor docs stay in step with each other and with the repo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (path) => readFileSync(join(root, path), "utf8");
const rules = [...read("CONTRIBUTING.md").matchAll(/^(\d+)\. \*\*/gm)].map((m) => Number(m[1]));

test("the contribution rules are numbered 1..n without gaps", () => {
  assert.ok(rules.length >= 13);
  assert.deepEqual(rules, rules.map((_, i) => i + 1));
});

test("every rule says whether it is enforced automatically or in review", () => {
  const section = read("CONTRIBUTING.md").split("## Contribution rules")[1].split("\n## ")[0];
  for (const line of section.split("\n").filter((l) => /^\d+\. \*\*/.test(l))) assert.match(line, /\*(auto|review)\*/, line.slice(0, 60));
});

test("the pull request template has a checklist item for every rule", () => {
  const template = read(".github/pull_request_template.md");
  for (const n of rules) assert.ok(template.includes(`(rule ${n})`), `no checklist item for rule ${n}`);
});

test("AGENTS.md and CLAUDE.md point at the rules instead of copying them", () => {
  for (const file of ["AGENTS.md", "CLAUDE.md"]) assert.match(read(file), /CONTRIBUTING\.md/, file);
});

test("relative links in the contributor docs resolve", () => {
  for (const file of ["README.md", "CONTRIBUTING.md", "AGENTS.md"]) {
    const links = [...read(file).matchAll(/\]\((?!https?:|#)([^)#]+)(?:#[^)]*)?\)/g)].map((m) => m[1]);
    for (const link of links) assert.ok(existsSync(join(root, link)), `${file}: broken link ${link}`);
  }
});

test("anchors that other files link to exist in CONTRIBUTING.md", () => {
  const headings = [...read("CONTRIBUTING.md").matchAll(/^#{2,3} (.+)$/gm)].map((m) => m[1].toLowerCase().replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-"));
  for (const file of ["README.md", "CONTRIBUTING.md", "AGENTS.md", ".github/pull_request_template.md"]) {
    for (const [, anchor] of read(file).matchAll(/CONTRIBUTING\.md#([\w-]+)/g)) assert.ok(headings.includes(anchor), `${file}: no heading for #${anchor}`);
    if (file === "CONTRIBUTING.md") for (const [, anchor] of read(file).matchAll(/\]\(#([\w-]+)\)/g)) assert.ok(headings.includes(anchor), `no heading for #${anchor}`);
  }
});
