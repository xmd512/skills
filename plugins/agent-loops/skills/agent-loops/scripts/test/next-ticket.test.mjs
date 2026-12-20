import { test } from "node:test";
import assert from "node:assert/strict";
import { dependencies, missingInputs, normalise, pickBatch, pickNext, touches, unmergedWork } from "../next-ticket.mjs";

const body = ({ deps = "none", inputs = "- [ ] None", touch } = {}) =>
  `**Owner:** Agent\n**Depends on:** ${deps}${touch ? `\n**Touches:** ${touch}` : ""}\n\n## Goal\nx\n\n## Inputs required from Xavier\n${inputs}\n\n## Acceptance criteria\n- [ ] works`;

const item = (number, status, extra = {}) => ({ id: `i${number}`, content: { number, title: `T${number}`, type: "Issue", body: body(extra), url: `u/${number}` }, status, labels: extra.labels ?? [] });

test("reads dependencies from the Depends on line", () => {
  assert.deepEqual(dependencies(body({ deps: "#26 (repo must exist), #33" })), [26, 33]);
  assert.deepEqual(dependencies(body()), []);
});

test("unchecked inputs are missing; 'None' and checked boxes are not", () => {
  assert.deepEqual(missingInputs(body({ inputs: "- [ ] Stripe account\n- [x] Prices" })), ["Stripe account"]);
  assert.deepEqual(missingInputs(body()), []);
  assert.deepEqual(missingInputs("no inputs section"), []);
});

test("picks the first Backlog issue in board order", () => {
  const { next } = pickNext(normalise({ items: [item(1, "Done"), item(2, "Backlog"), item(3, "Backlog")] }));
  assert.equal(next.number, 2);
});

test("skips tickets that need input, wait on unfinished work, or are epics", () => {
  const items = normalise({
    items: [
      item(10, "Backlog", { labels: ["epic"] }),
      item(11, "Backlog", { inputs: "- [ ] Offer prices" }),
      item(12, "Backlog", { deps: "#13" }),
      item(13, "In Progress"),
      item(14, "Backlog", { deps: "#15" }),
      item(15, "In Production"),
    ],
  });
  const { next, skipped } = pickNext(items);
  assert.equal(next.number, 14);
  assert.deepEqual(skipped.map((s) => s.number), [10, 11, 12]);
  assert.match(skipped[1].reason, /Offer prices/);
  assert.match(skipped[2].reason, /#13/);
});

test("dependencies that aren't on the board don't block", () => {
  const { next } = pickNext(normalise({ items: [item(1, "Backlog", { deps: "#999" })] }));
  assert.equal(next.number, 1);
});

test("pull requests and drafts are never picked", () => {
  const pr = { ...item(5, "Backlog"), content: { ...item(5, "Backlog").content, type: "PullRequest" } };
  assert.equal(pickNext(normalise({ items: [pr] })).next, null);
});

test("custom column names from .agent-loops.json are respected", () => {
  const states = { backlog: "To Do", inProgress: "Doing", blocked: "Blocked", done: "Review", inProduction: "Shipped" };
  const { next } = pickNext(normalise({ items: [item(1, "To Do", { deps: "#2" }), item(2, "Shipped")] }), { states });
  assert.equal(next.number, 1);
});

test("returns null when nothing is workable", () => {
  assert.equal(pickNext(normalise({ items: [item(1, "Backlog", { inputs: "- [ ] x" })] })).next, null);
});

test("reads the Touches line", () => {
  assert.deepEqual(touches(body({ touch: "`src/app/start`, src/lib/brief.ts" })), ["src/app/start", "src/lib/brief.ts"]);
  assert.deepEqual(touches(body()), []);
});

test("batches independent tickets with disjoint Touches", () => {
  const items = normalise({
    items: [
      item(1, "Backlog", { touch: "src/app/a" }),
      item(2, "Backlog", { touch: "src/app/a/page.tsx" }),
      item(3, "Backlog", { touch: "docs" }),
      item(4, "Backlog", { touch: "src/lib", deps: "#1" }),
      item(5, "Backlog", { touch: "scripts" }),
    ],
  });
  assert.deepEqual(pickBatch(items, 3).batch.map((t) => t.number), [1, 3, 5]);
});

test("a ticket without Touches only runs alone", () => {
  const items = normalise({ items: [item(1, "Backlog"), item(2, "Backlog", { touch: "docs" })] });
  assert.deepEqual(pickBatch(items, 3).batch.map((t) => t.number), [1]);
  const items2 = normalise({ items: [item(2, "Backlog", { touch: "docs" }), item(1, "Backlog")] });
  assert.deepEqual(pickBatch(items2, 3).batch.map((t) => t.number), [2]);
});

// ── review + QA fixes ─────────────────────────────────────────
import { spawnSync } from "node:child_process";
import { mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const cli = join(dirname(fileURLToPath(import.meta.url)), "..", "next-ticket.mjs");
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
const tmp = (name, text) => {
  const f = join(mkdtempSync(join(tmpdir(), "nt-")), name);
  writeFileSync(f, text);
  return f;
};
const repoItem = (repo, number, status, extra = {}) => ({ ...item(number, status, extra), content: { ...item(number, status, extra).content, repository: repo } });

test("multi-repo boards: only the given repo's tickets are picked, and dependencies resolve within that repo", () => {
  const items = normalise({
    items: [
      repoItem("acme/lib", 5, "Backlog"),
      repoItem("acme/web", 6, "Backlog", { deps: "#5" }),
      repoItem("acme/web", 5, "In Progress"),
    ],
  });
  const { next, skipped } = pickNext(items, { repo: "acme/web" });
  assert.equal(next, null);
  assert.match(skipped[0].reason, /#5/);
  assert.equal(pickNext(items, { repo: "acme/lib" }).next.number, 5);
});

test("a status field with a custom name is read via statusField", () => {
  const raw = { items: [{ ...item(1, null), stage: "Backlog" }] };
  assert.equal(pickNext(normalise(raw, { statusField: "Stage" })).next.number, 1);
});

test("tickets that failed twice are skipped", () => {
  const { next, skipped } = pickNext(normalise({ items: [item(1, "Backlog"), item(2, "Backlog")] }), { exclude: [1] });
  assert.equal(next.number, 2);
  assert.match(skipped[0].reason, /failed/);
});

test("CLI: missing or invalid board file gives a clear error, not a stack trace", () => {
  const missing = run("/nonexistent/board.json");
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /can't read/i);
  assert.doesNotMatch(missing.stderr, /at .*\(node:/);
  const bad = run(tmp("bad.json", "not json"));
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /not valid JSON/i);
});

test("CLI: --parallel must be a positive integer", () => {
  const r = run(tmp("b.json", '{"items":[]}'), "--parallel", "abc");
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--parallel/);
});

test("CLI: an empty board says so", () => {
  const r = run(tmp("b.json", '{"items":[]}'));
  assert.equal(r.status, 3);
  assert.match(r.stdout, /no Backlog tickets/i);
});

test("CLI: usage lists every option", () => {
  const r = run();
  assert.equal(r.status, 2);
  for (const flag of ["--parallel", "--repo", "--config", "--exclude", "--json"]) assert.match(r.stderr, new RegExp(flag));
});

test("'none' and Related references on the Depends on line aren't dependencies", () => {
  assert.deepEqual(dependencies("**Depends on:** none · Related: #28 (agent-loops skill), #26 (skills pack)"), []);
  assert.deepEqual(dependencies("**Depends on:** #5 · Related: #6"), [5]);
  assert.deepEqual(dependencies("**Depends on:** #27 (read-only; does not wait on #33)"), [27]);
  assert.deepEqual(dependencies("**Depends on:** #26, plus at least one shipped skill (#28 or #29)"), [26, 28, 29]);
});

test("prose mentioning 'depends on' doesn't hide the Depends on line", () => {
  assert.deepEqual(dependencies("This depends on nothing new.\n**Depends on:** #12"), [12]);
});

test("a ticket never joins a batch ahead of a dependency that was left out of it", () => {
  const items = normalise({
    items: [
      item(1, "Backlog", { touch: "src" }),
      item(2, "Backlog", { touch: "src/app" }),
      item(3, "Backlog", { touch: "docs", deps: "#2" }),
    ],
  });
  assert.deepEqual(pickBatch(items, 3).batch.map((t) => t.number), [1]);
});

test("bodies with CRLF line endings are read the same", () => {
  const crlf = body({ inputs: "- [ ] Stripe account", deps: "#3", touch: "docs" }).replaceAll("\n", "\r\n");
  assert.deepEqual(missingInputs(crlf), ["Stripe account"]);
  assert.deepEqual(dependencies(crlf), [3]);
  assert.deepEqual(touches(crlf), ["docs"]);
});

test("Touches written with ./ or globs still overlap", () => {
  assert.deepEqual(touches("Touches: ./src/app/**, src/*.ts, docs/"), ["src/app", "src", "docs/"]);
  const items = normalise({ items: [item(1, "Backlog", { touch: "src/*.ts" }), item(2, "Backlog", { touch: "./src/a.ts" }), item(3, "Backlog", { touch: "**/*.md" }), item(4, "Backlog", { touch: "scripts" })] });
  assert.deepEqual(pickBatch(items, 4).batch.map((t) => t.number), [1, 4]);
});

test("CLI: runs when reached through a symlinked skill directory", () => {
  const link = join(mkdtempSync(join(tmpdir(), "nt-link-")), "scripts");
  symlinkSync(dirname(cli), link);
  const r = spawnSync(process.execPath, [join(link, "next-ticket.mjs"), tmp("b.json", '{"items":[]}')], { encoding: "utf8" });
  assert.equal(r.status, 3, r.stdout + r.stderr);
  assert.match(r.stdout, /no Backlog tickets/i);
});

test("--repo matches whatever its letter case", () => {
  const items = normalise({ items: [repoItem("acme/web", 1, "Backlog")] });
  assert.equal(pickNext(items, { repo: "Acme/Web" }).next?.number, 1);
  const board = tmp("b.json", JSON.stringify({ items: [repoItem("acme/web", 2, "Backlog", { inputs: "- [ ] x" })] }));
  assert.doesNotMatch(run(board, "--repo", "Acme/Web").stdout, /no Backlog tickets/i);
});

test("a multi-word status field is read however gh cased its key", () => {
  const raw = { items: [{ ...item(1, null), "dev Status": "Backlog" }] };
  assert.equal(pickNext(normalise(raw, { statusField: "Dev Status" })).next?.number, 1);
});

test("a Done dependency waits while an open PR still closes it", () => {
  const items = normalise({ items: [item(1, "Done"), item(2, "Backlog", { deps: "#1" })] });
  for (const pr of [
    { number: 7, closingIssuesReferences: [{ number: 1 }] },
    { number: 7, body: "Stacked.\n\nCloses #1", closingIssuesReferences: [] },
  ]) {
    const { next, skipped } = pickNext(items, { unmerged: unmergedWork([pr]) });
    assert.equal(next, null);
    assert.match(skipped[0].reason, /#1 \(PR #7 not merged\)/);
  }
  assert.equal(pickNext(items, { unmerged: unmergedWork([{ number: 8, body: "Part of #1" }]) }).next.number, 2);
});

test("In Production counts as finished whatever PRs are open", () => {
  const items = normalise({ items: [item(1, "In Production"), item(2, "Backlog", { deps: "#1" })] });
  assert.equal(pickNext(items, { unmerged: new Map([[1, 7]]) }).next.number, 2);
});

test("dependencies listed under a heading or a bare label are read", () => {
  assert.deepEqual(dependencies("## Depends on\n\n- #12\n- #14\n\n## Goal\n- #99"), [12, 14]);
  assert.deepEqual(dependencies("**Depends on:**\n- #3\nThen #4"), [3]);
  assert.deepEqual(dependencies("**Depends on:** none\n- #5"), []);
});

test("a planner key blocks until that ticket is finished, even if it isn't on the board", () => {
  const ticket = (number, status, body = "") => ({ number, key: `PROJ-${number}`, status, type: "Issue", title: "t", body, labels: [] });
  const waiting = ticket(2, "Backlog", "Depends on: PROJ-1");
  assert.equal(pickNext(normalise([ticket(1, "In Progress"), waiting])).next, null);
  assert.equal(pickNext(normalise([waiting])).next, null);
  assert.equal(pickNext(normalise([ticket(1, "Done"), waiting])).next.number, 2);
});

test("loose lists, bare references and earlier prose still give the dependencies", () => {
  assert.deepEqual(dependencies("## Depends on\n\n- #12\n\n- #14\n\n## Goal"), [12, 14]);
  assert.deepEqual(dependencies("## Depends on\n\n#12, #14"), [12, 14]);
  assert.deepEqual(dependencies("**Depends on:**\n#12"), [12]);
  assert.deepEqual(dependencies("This depends on the schema.\n\n## Depends on\n- #12"), [12]);
});

test("words that look like keys never block a ticket", () => {
  assert.deepEqual(dependencies("The layout depends on HTML-5 support."), []);
  const items = normalise([{ number: 9, status: "Backlog", type: "Issue", title: "t", body: "Depends on: UTF-8 everywhere", labels: [] }]);
  assert.equal(pickNext(items).next.number, 9);
});
