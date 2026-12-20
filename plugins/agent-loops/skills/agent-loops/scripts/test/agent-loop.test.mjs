import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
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
if (role === "Staff QA Tester") console.log(process.env.QA_OUTPUT ?? "QA PASSED");
if (process.env.PROMPT_LOG) require("fs").appendFileSync(process.env.PROMPT_LOG, prompt + "\\n");
if (process.env.ALLOW_LOG) require("fs").appendFileSync(process.env.ALLOW_LOG, args[args.indexOf("--allowedTools") + 1] + "\\n");
`;

function repoDir() {
  const dir = mkdtempSync(join(tmpdir(), "al-"));
  spawnSync("git", ["init", "-q"], { cwd: dir });
  return dir;
}

function runTicket(env = {}, args = [], dir = repoDir()) {
  for (const [name, text] of [["claude", claudeStub], ["gh", `#!/bin/sh\necho "$*" >> "${join(dir, "gh.log")}"\ncase "$*" in "pr list"*) echo "$OPEN_PR" ;; *) echo ITEM ;; esac\n`]]) {
    writeFileSync(join(dir, name), text);
    chmodSync(join(dir, name), 0o755);
  }
  return spawnSync("bash", [runner, "--project", "1", "--owner", "o", "--repo", "o/r", "--ticket", "1", ...args], {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, OPEN_PR: "", ...env, PATH: `${dir}${delimiter}${process.env.PATH}` },
  });
}

test("every phase receives its prompt, with and without --model", () => {
  for (const args of [[], ["--model", "sonnet"]]) {
    const r = runTicket({}, args);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Done with #1/);
  }
});

test("a failed review can't be passed over by QA", () => {
  const r = runTicket({ REVIEWER_EXIT: "1" });
  assert.equal(r.status, 4, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /Staff QA Tester|Done with/);
});

test("a BLOCKED engineer that mentions a PR doesn't send that PR to review", () => {
  const r = runTicket({ ENGINEER_OUTPUT: "BLOCKED: waiting for https://github.com/o/r/pull/9 to merge" });
  assert.equal(r.status, 4, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /Principal Reviewer/);
});

test("the verdict is found even when something follows it", () => {
  const r = runTicket({ QA_OUTPUT: "```\n**QA PASSED**\n```\n\nLet me know if you need anything else." });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("a sentence that only mentions QA PASSED isn't a pass", () => {
  const r = runTicket({ QA_OUTPUT: "I can't report QA PASSED: the preview never loaded." });
  assert.equal(r.status, 4, r.stdout + r.stderr);
});

test("only a PR URL on its own line counts as the Engineer's PR", () => {
  const r = runTicket({ ENGINEER_OUTPUT: "I stopped. See https://github.com/o/r/pull/9 for the earlier attempt." });
  assert.equal(r.status, 4, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /Principal Reviewer/);
});

test("a first failure returns the card to Backlog, a second moves it to Blocked", () => {
  const dir = repoDir();
  const config = {
    board: { projectId: "P", statusFieldId: "F" },
    stateIds: { Backlog: "opt-backlog", Blocked: "opt-blocked" },
  };
  writeFileSync(join(dir, ".agent-loops.json"), JSON.stringify(config));
  const moves = () => readFileSync(join(dir, "gh.log"), "utf8").match(/opt-\w+/g);
  runTicket({ REVIEWER_EXIT: "1" }, [], dir);
  assert.deepEqual(moves(), ["opt-backlog"]);
  runTicket({ REVIEWER_EXIT: "1" }, [], dir);
  assert.deepEqual(moves(), ["opt-backlog", "opt-blocked"]);
});

test("a BLOCKED ticket goes to Blocked, not back to Backlog", () => {
  const dir = repoDir();
  writeFileSync(join(dir, ".agent-loops.json"), JSON.stringify({ board: { projectId: "P", statusFieldId: "F" }, stateIds: { Backlog: "opt-backlog", Blocked: "opt-blocked" } }));
  runTicket({ ENGINEER_OUTPUT: "BLOCKED: needs a price" }, [], dir);
  assert.deepEqual(readFileSync(join(dir, "gh.log"), "utf8").match(/opt-\w+/g), ["opt-blocked"]);
});

test("AGENT_LOOP_ALLOW adds the repo's own tools to the allow list", () => {
  const dir = repoDir();
  const log = join(dir, "allow.log");
  runTicket({ AGENT_LOOP_ALLOW: "Bash(pytest:*)", ALLOW_LOG: log }, [], dir);
  assert.ok(existsSync(log));
  assert.match(readFileSync(log, "utf8"), /Bash\(git:\*\).* Bash\(pytest:\*\)/);
});

test("a retry continues the ticket's open PR instead of opening another", () => {
  const dir = repoDir();
  const log = join(dir, "prompts.log");
  const r = runTicket({ OPEN_PR: "https://github.com/o/r/pull/7", ENGINEER_OUTPUT: "PR: [#7](https://github.com/o/r/pull/7)", PROMPT_LOG: log }, [], dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Done with #1 → https:\/\/github\.com\/o\/r\/pull\/7/);
  assert.match(readFileSync(log, "utf8"), /Staff Engineer.*Continue on https:\/\/github\.com\/o\/r\/pull\/7/);
});

function cloudDir() {
  const dir = repoDir();
  writeFileSync(join(dir, ".agent-loops.json"), JSON.stringify({ board: { projectId: "P", statusFieldId: "F" }, stateIds: { Backlog: "b1", "In Progress": "p1", Blocked: "k1" } }));
  return dir;
}

test("--cloud claims the card before it returns, so a loop can't dispatch it twice", () => {
  const dir = cloudDir();
  const r = runTicket({}, ["--cloud"], dir);
  assert.match(readFileSync(join(dir, "gh.log"), "utf8"), /item-edit .*--single-select-option-id p1/, r.stdout + r.stderr);
});

test("--cloud doesn't dispatch a card it can't claim", () => {
  const dir = repoDir();
  const log = join(dir, "prompts.log");
  const r = runTicket({ PROMPT_LOG: log }, ["--cloud"], dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /Not dispatching #1/);
  assert.equal(existsSync(log), false);
});
