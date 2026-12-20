import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { symlinkSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { childrenOf, gate, mergeOrder, parseTargets } from "../review-plan.mjs";

const pr = (number, head, base = "main", extra = {}) => ({ number, headRefName: head, baseRefName: base, isDraft: false, files: [], body: "", ...extra });

// ── arguments ──────────────────────────────────────────────
test("PR URLs, with sub-paths and query strings", () => {
  const { targets, needsConfirm } = parseTargets(["https://github.com/acme/web/pull/12/files?w=1"], "me/here");
  assert.deepEqual(targets, [{ repo: "acme/web", number: 12 }]);
  assert.equal(needsConfirm, false);
});

test("pulls URLs mean every open PR, and several repos are allowed", () => {
  const { targets } = parseTargets(["https://github.com/acme/web/pulls", "https://github.com/acme/api/pulls?q=is%3Aopen"], null);
  assert.deepEqual(targets, [{ repo: "acme/web", number: null }, { repo: "acme/api", number: null }]);
});

test("bare numbers refer to the current repo", () => {
  assert.deepEqual(parseTargets(["#7", "9"], "me/here").targets, [{ repo: "me/here", number: 7 }, { repo: "me/here", number: 9 }]);
});

test("no target means the current repo, and needs confirmation", () => {
  const r = parseTargets(["--no-merge"], "me/here");
  assert.deepEqual(r.targets, [{ repo: "me/here", number: null }]);
  assert.equal(r.needsConfirm, true);
  assert.equal(r.noMerge, true);
});

test("bad input is rejected", () => {
  assert.throws(() => parseTargets([], null), /not in a GitHub repo/i);
  assert.throws(() => parseTargets(["https://gitlab.com/a/b/-/merge_requests/1"], "me/here"), /not a GitHub/i);
  assert.throws(() => parseTargets(["--force"], "me/here"), /unknown option/i);
});

// ── merge order ────────────────────────────────────────────
test("stacked PRs merge parent first, whatever order they are listed in", () => {
  const { order } = mergeOrder([pr(3, "c", "b"), pr(1, "a"), pr(2, "b", "a")], "main");
  assert.deepEqual(order, [1, 2, 3]);
});

test("written dependencies are respected", () => {
  const { order } = mergeOrder([pr(5, "a", "main", { body: "Depends on #9" }), pr(9, "b")], "main");
  assert.deepEqual(order, [9, 5]);
});

test("independent PRs go oldest first, and a preferred order wins where dependencies allow", () => {
  const prs = [pr(46, "x"), pr(47, "y"), pr(40, "a"), pr(43, "b", "a")];
  assert.deepEqual(mergeOrder(prs, "main").order, [40, 43, 46, 47]);
  assert.deepEqual(mergeOrder(prs, "main", { prefer: [43, 47, 40, 46] }).order, [47, 40, 43, 46]);
});

test("choosing one PR brings its unmerged parents with it", () => {
  const r = mergeOrder([pr(1, "a"), pr(2, "b", "a"), pr(3, "c")], "main", { only: [2] });
  assert.deepEqual(r.order, [1, 2]);
  assert.deepEqual(r.added, [1]);
});

test("drafts, orphaned bases and cycles are blocked, along with everything on top of them", () => {
  const r = mergeOrder(
    [pr(1, "a", "main", { isDraft: true }), pr(2, "b", "a"), pr(3, "c", "gone"), pr(4, "d", "e"), pr(5, "e", "d"), pr(6, "f")],
    "main",
  );
  assert.deepEqual(r.order, [6]);
  const why = Object.fromEntries(r.blocked.map((b) => [b.number, b.reason]));
  assert.match(why[1], /draft/);
  assert.match(why[2], /#1/);
  assert.match(why[3], /gone/);
  assert.match(why[4], /cycle/);
  assert.match(why[5], /cycle/);
});

test("overlapping files are reported so conflicts are expected", () => {
  const prs = [pr(1, "a", "main", { files: [{ path: "docs/A.md" }] }), pr(2, "b", "main", { files: [{ path: "docs/A.md" }, { path: "x" }] })];
  assert.deepEqual(mergeOrder(prs, "main").overlaps, [{ prs: [1, 2], files: ["docs/A.md"] }]);
});

test("childrenOf finds PRs to retarget before a branch is deleted", () => {
  const prs = [pr(1, "a"), pr(2, "b", "a"), pr(3, "c", "a"), pr(4, "d", "b")];
  assert.deepEqual(childrenOf(prs, 1), [2, 3]);
});

test("a fork's or the default branch's head never counts as a stack parent", () => {
  for (const odd of [pr(1, "main", "main", { isCrossRepository: true }), pr(1, "main", "release")]) {
    const prs = [odd, pr(2, "b")];
    assert.ok(mergeOrder(prs, "main").order.includes(2));
    assert.deepEqual(childrenOf(prs, 1, "main"), []);
  }
});

test("asking for a PR that is not open says so", () => {
  const r = mergeOrder([pr(1, "a")], "main", { only: [12] });
  assert.deepEqual(r.order, []);
  assert.deepEqual(r.blocked, [{ number: 12, reason: "not an open PR" }]);
});

// ── merge gate ─────────────────────────────────────────────
const good = () => ({
  pr: {
    isDraft: false, isCrossRepository: false, author: { login: "me" }, baseRefName: "main", mergeable: "MERGEABLE", headRefOid: "abc",
    reviewDecision: "", reviews: [],
    statusCheckRollup: [{ name: "ci", status: "COMPLETED", conclusion: "SUCCESS" }, { context: "Vercel", state: "SUCCESS" }],
  },
  defaultBranch: "main", viewer: "me", reviewedSha: "abc", unresolvedThreads: 0, importantFindings: 0, testsPassed: "ci",
});

test("gate passes when everything holds", () => {
  assert.deepEqual(gate(good()), { ok: true, reasons: [] });
});

for (const [name, change, expected] of [
  ["draft", (g) => (g.pr.isDraft = true), /draft/],
  ["fork", (g) => (g.pr.isCrossRepository = true), /fork/],
  ["someone else's PR", (g) => (g.pr.author.login = "them"), /author/],
  ["wrong base", (g) => (g.pr.baseRefName = "a"), /base/],
  ["conflicts", (g) => (g.pr.mergeable = "CONFLICTING"), /mergeable/],
  ["unknown mergeability", (g) => (g.pr.mergeable = "UNKNOWN"), /mergeable/],
  ["new commits since review", (g) => (g.pr.headRefOid = "def"), /changed since/],
  ["open thread", (g) => (g.unresolvedThreads = 1), /thread/],
  ["important finding", (g) => (g.importantFindings = 2), /finding/],
  ["failed check", (g) => (g.pr.statusCheckRollup[0].conclusion = "FAILURE"), /ci/],
  ["pending check", (g) => (g.pr.statusCheckRollup[0] = { name: "ci", status: "IN_PROGRESS", conclusion: "" }), /ci/],
  ["failed commit status", (g) => (g.pr.statusCheckRollup[1].state = "FAILURE"), /Vercel/],
  ["changes requested", (g) => (g.pr.reviewDecision = "CHANGES_REQUESTED"), /changes/],
  ["a reviewer requested changes", (g) => (g.pr.reviews = [{ author: { login: "a" }, state: "CHANGES_REQUESTED" }]), /changes/],
  ["a later comment does not withdraw requested changes", (g) => (g.pr.reviews = ["CHANGES_REQUESTED", "COMMENTED"].map((state) => ({ author: { login: "a" }, state }))), /changes/],
  ["reviews never fetched", (g) => delete g.pr.reviews, /reviews/],
  ["checks never fetched", (g) => delete g.pr.statusCheckRollup, /checks/],
  ["no tests ran anywhere", (g) => (g.testsPassed = null), /tests/],
  ["threads never counted", (g) => delete g.unresolvedThreads, /thread/],
]) {
  test(`gate blocks: ${name}`, () => {
    const input = good();
    change(input);
    const r = gate(input);
    assert.equal(r.ok, false);
    assert.match(r.reasons.join("; "), expected);
  });
}

// ── CLI ────────────────────────────────────────────────────
const cli = join(dirname(fileURLToPath(import.meta.url)), "..", "review-plan.mjs");
const run = (file, ...args) => spawnSync(process.execPath, [file, ...args], { encoding: "utf8" });

test("CLI orders a PR list, also when run through a symlink", () => {
  const dir = mkdtempSync(join(tmpdir(), "rp-"));
  writeFileSync(join(dir, "prs.json"), JSON.stringify([pr(2, "b", "a"), pr(1, "a")]));
  symlinkSync(cli, join(dir, "link.mjs"));
  for (const file of [cli, join(dir, "link.mjs")]) {
    const r = run(file, "order", join(dir, "prs.json"), "--default", "main");
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout).order, [1, 2]);
  }
});

test("CLI accepts #numbers in --only", () => {
  const dir = mkdtempSync(join(tmpdir(), "rp-"));
  writeFileSync(join(dir, "prs.json"), JSON.stringify([pr(1, "a"), pr(2, "b")]));
  const r = run(cli, "order", join(dir, "prs.json"), "--default", "main", "--only", "#2");
  assert.deepEqual(JSON.parse(r.stdout).order, [2]);
  assert.equal(run(cli, "order", join(dir, "prs.json"), "--default", "main", "--only", "abc").status, 2);
});

test("a later approval from the same reviewer withdraws requested changes", () => {
  const g = good();
  g.pr.reviews = ["CHANGES_REQUESTED", "APPROVED"].map((state) => ({ author: { login: "a" }, state }));
  assert.equal(gate(g).ok, true);
});

test("CLI rejects a list with any entry that is not a PR number", () => {
  const dir = mkdtempSync(join(tmpdir(), "rp-"));
  writeFileSync(join(dir, "prs.json"), JSON.stringify([pr(1, "a"), pr(2, "b")]));
  for (const flag of ["--only", "--prefer"]) {
    assert.equal(run(cli, "order", join(dir, "prs.json"), "--default", "main", flag, "2,abc").status, 2);
  }
});

test("CLI gives a clear error and usage exit code", () => {
  assert.equal(run(cli).status, 2);
  const r = run(cli, "order", "/nonexistent.json", "--default", "main");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /can't read/i);
  assert.doesNotMatch(r.stderr, /node:internal|at .*\(/);
});
