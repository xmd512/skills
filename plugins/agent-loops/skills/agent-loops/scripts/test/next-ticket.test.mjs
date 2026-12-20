import { test } from "node:test";
import assert from "node:assert/strict";
import { dependencies, missingInputs, normalise, pickBatch, pickNext, touches } from "../next-ticket.mjs";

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
