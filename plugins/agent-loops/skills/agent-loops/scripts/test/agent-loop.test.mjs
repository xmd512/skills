import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const runner = join(dirname(fileURLToPath(import.meta.url)), "..", "agent-loop.sh");

// Stands in for `claude -p`, parsing arguments like the real CLI: the tool-list
// flags are variadic and take everything up to the next flag or `--`.
const claudeStub = `#!/usr/bin/env node
const args = process.argv.slice(2);
let prompt = null;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--") { prompt = args[i + 1] ?? prompt; break; }
  if (a === "--allowedTools" || a === "--disallowedTools") { while (i + 1 < args.length && !args[i + 1].startsWith("-")) i++; continue; }
  if (["--permission-mode", "--max-budget-usd", "--output-format", "--model"].includes(a)) { i++; continue; }
  if (!a.startsWith("-")) prompt = a;
}
if (!prompt) { console.error("Error: Input must be provided"); process.exit(1); }
const role = /You are the (Staff Engineer|Principal Reviewer|Staff QA Tester)/.exec(prompt)[1];
if (role === "Staff Engineer") console.log(process.env.ENGINEER_OUTPUT ?? "https://github.com/o/r/pull/2");
if (role === "Principal Reviewer") { console.log("reviewed"); process.exit(Number(process.env.REVIEWER_EXIT ?? 0)); }
if (role === "Staff QA Tester") console.log("QA PASSED");
`;

function runTicket(env = {}, ...args) {
  const dir = mkdtempSync(join(tmpdir(), "al-"));
  spawnSync("git", ["init", "-q"], { cwd: dir });
  for (const [name, text] of [["claude", claudeStub], ["gh", "#!/bin/sh\nexit 0\n"]]) {
    writeFileSync(join(dir, name), text);
    chmodSync(join(dir, name), 0o755);
  }
  return spawnSync("bash", [runner, "--project", "1", "--owner", "o", "--repo", "o/r", "--ticket", "1", ...args], {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, ...env, PATH: `${dir}${delimiter}${process.env.PATH}` },
  });
}

test("every phase receives its prompt, with and without --model", () => {
  for (const args of [[], ["--model", "sonnet"]]) {
    const r = runTicket({}, ...args);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Done with #1/);
  }
});

test("a failed review can't be passed over by QA", () => {
  const r = runTicket({ REVIEWER_EXIT: "1" }, "--model", "sonnet");
  assert.equal(r.status, 4, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /Staff QA Tester|Done with/);
});

test("a BLOCKED engineer that mentions a PR doesn't send that PR to review", () => {
  const r = runTicket({ ENGINEER_OUTPUT: "BLOCKED: waiting for https://github.com/o/r/pull/9 to merge" }, "--model", "sonnet");
  assert.equal(r.status, 4, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /Principal Reviewer/);
});
