import { test } from "node:test";
import assert from "node:assert/strict";
import { isProductionSuccess, movesFor, run } from "../../templates/github-actions/in-production.mjs";

const event = (state, environment, sha = "c3") => ({ deployment_status: { state, environment }, deployment: { id: 9, sha, environment } });

test("only successful production deployments count, including Vercel's suffixed names", () => {
  assert.equal(isProductionSuccess(event("success", "Production")), true);
  assert.equal(isProductionSuccess(event("success", "Production – web")), true);
  assert.equal(isProductionSuccess(event("success", "Preview")), false);
  assert.equal(isProductionSuccess(event("failure", "Production")), false);
});

test("custom done column names are honoured", () => {
  const items = [{ itemId: "a", number: 1, status: "Shipped" }, { itemId: "b", number: 2, status: "Done" }];
  assert.deepEqual(movesFor(items, "Shipped"), [{ itemId: "a", number: 1 }]);
  assert.deepEqual(movesFor(items), [{ itemId: "b", number: 2 }]);
});

test("run moves Done cards using the client's done status", async () => {
  const moved = [];
  const gh = {
    doneStatus: "Review",
    previousProductionSha: async () => null,
    commitsBetween: async () => [],
    pullRequestsForCommit: async () => [4],
    closingIssues: async () => [3],
    projectItems: async (ns) => ns.map((n) => ({ itemId: `i${n}`, number: n, status: n === 3 ? "Review" : "Done" })),
    setInProduction: async (id) => moved.push(id),
  };
  await run(event("success", "Production"), gh);
  assert.deepEqual(moved, ["i3"]);
});
