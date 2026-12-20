#!/usr/bin/env node
// The deterministic parts of /pr-review: what was asked for, what order to merge
// in, and whether a PR may be merged. Pure functions plus a small CLI.
//
//   review-plan.mjs parse [--current owner/name] -- <args...>
//   review-plan.mjs order <prs.json> --default main [--only 2,3] [--prefer 40,43]
//   review-plan.mjs gate <input.json>
//
// prs.json: gh pr list --state open --limit 200 --json number,title,headRefName,baseRefName,isDraft,body,files,author,isCrossRepository

import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const USAGE = "usage: review-plan.mjs parse [--current o/r] -- <args> | order <prs.json> --default <branch> [--only n,n] [--prefer n,n] | gate <input.json>";

export function parseTargets(args, currentRepo) {
  const targets = [];
  let noMerge = false;
  let dryRun = false;
  for (const arg of args) {
    if (arg === "--no-merge") noMerge = true;
    else if (arg === "--dry-run") dryRun = true;
    else if (arg.startsWith("--")) throw new Error(`Unknown option: ${arg} (use --no-merge or --dry-run)`);
    else if (/^#?\d+$/.test(arg)) {
      if (!currentRepo) throw new Error(`"${arg}" needs a repo: you're not in a GitHub repo. Pass the PR URL.`);
      targets.push({ repo: currentRepo, number: Number(arg.replace("#", "")) });
    } else {
      const m = arg.match(/^(?:https?:\/\/)?github\.com\/([\w.-]+\/[\w.-]+?)\/(?:pull\/(\d+)(?:\/[^?#]*)?|pulls\/?)(?:[?#].*)?$/);
      if (!m) throw new Error(`"${arg}" is not a GitHub pull request or /pulls URL.`);
      targets.push({ repo: m[1], number: m[2] ? Number(m[2]) : null });
    }
  }
  const needsConfirm = targets.length === 0;
  if (needsConfirm) {
    if (!currentRepo) throw new Error("No URL given and you're not in a GitHub repo.");
    targets.push({ repo: currentRepo, number: null });
  }
  return { targets, needsConfirm, noMerge, dryRun };
}

/** PRs whose head branch others can stack on: not a fork's, and not the default branch itself. */
const stackable = (prs, defaultBranch) => prs.filter((p) => !p.isCrossRepository && p.headRefName !== defaultBranch);

/** Parents of each PR: the PR whose branch it is based on, plus written "depends on / stacked on" lines. */
function parentsOf(prs, defaultBranch) {
  const byHead = new Map(stackable(prs, defaultBranch).map((p) => [p.headRefName, p.number]));
  const numbers = new Set(prs.map((p) => p.number));
  return new Map(
    prs.map((p) => {
      const parents = new Set();
      if (byHead.has(p.baseRefName)) parents.add(byHead.get(p.baseRefName));
      for (const line of String(p.body ?? "").split("\n")) {
        if (!/^\W*(depends on|stacked on|merge after)\b/i.test(line)) continue;
        for (const m of line.matchAll(/(?<![\w/])#(\d+)/g)) if (numbers.has(Number(m[1]))) parents.add(Number(m[1]));
      }
      parents.delete(p.number);
      return [p.number, [...parents]];
    }),
  );
}

export function childrenOf(prs, number, defaultBranch) {
  const head = stackable(prs, defaultBranch).find((p) => p.number === number)?.headRefName;
  if (head === undefined) return [];
  return prs.filter((p) => p.baseRefName === head).map((p) => p.number).sort((a, b) => a - b);
}

/**
 * Dependencies first; among PRs that are ready, `prefer` order, then oldest
 * first. `only` limits the run to some PRs and pulls in their open parents.
 */
export function mergeOrder(prs, defaultBranch, { only = null, prefer = [] } = {}) {
  const parents = parentsOf(prs, defaultBranch);
  const byNumber = new Map(prs.map((p) => [p.number, p]));

  let wanted = prs.map((p) => p.number);
  const added = [];
  if (only) {
    const set = new Set();
    const visit = (n) => {
      if (set.has(n) || !byNumber.has(n)) return;
      set.add(n);
      for (const parent of parents.get(n)) {
        if (!only.includes(parent) && !set.has(parent)) added.push(parent);
        visit(parent);
      }
    };
    only.forEach(visit);
    wanted = [...set];
  }

  const rank = (n) => (prefer.includes(n) ? prefer.indexOf(n) : prefer.length + n);
  const heads = new Set(stackable(prs, defaultBranch).map((p) => p.headRefName));
  const pending = new Set(wanted);
  const blocked = new Map((only ?? []).filter((n) => !byNumber.has(n)).map((n) => [n, "not an open PR"]));
  for (const n of wanted) {
    const p = byNumber.get(n);
    if (p.isDraft) blocked.set(n, "draft");
    else if (p.baseRefName !== defaultBranch && !heads.has(p.baseRefName)) blocked.set(n, `base branch "${p.baseRefName}" has no open PR`);
  }
  blocked.forEach((_, n) => pending.delete(n));

  const order = [];
  for (;;) {
    let changed = false;
    for (const n of [...pending]) {
      const stuck = parents.get(n).find((x) => blocked.has(x));
      if (stuck === undefined) continue;
      blocked.set(n, `waits on #${stuck}, which is blocked`);
      pending.delete(n);
      changed = true;
    }
    if (changed) continue;
    const ready = [...pending].filter((n) => parents.get(n).every((x) => order.includes(x))).sort((a, b) => rank(a) - rank(b));
    if (!ready.length) break;
    order.push(ready[0]);
    pending.delete(ready[0]);
  }
  pending.forEach((n) => blocked.set(n, "dependency cycle"));

  const overlaps = [];
  order.forEach((a, i) => {
    for (const b of order.slice(i + 1)) {
      const mine = new Set((byNumber.get(a).files ?? []).map((f) => f.path));
      const files = (byNumber.get(b).files ?? []).map((f) => f.path).filter((f) => mine.has(f));
      if (files.length) overlaps.push({ prs: [a, b], files });
    }
  });

  return { order, added, blocked: [...blocked].map(([number, reason]) => ({ number, reason })), overlaps };
}

const PASSING = new Set(["SUCCESS", "NEUTRAL", "SKIPPED"]);

/** Reviewers whose last verdict asks for changes; a later comment doesn't withdraw it. */
function changesRequested(reviews) {
  const verdicts = new Map();
  for (const r of reviews) if (r.state === "APPROVED" || r.state === "CHANGES_REQUESTED") verdicts.set(r.author?.login ?? r, r.state);
  return [...verdicts.values()].includes("CHANGES_REQUESTED");
}

/** May this exact commit be merged? Missing information blocks. */
export function gate({ pr, defaultBranch, viewer, reviewedSha, unresolvedThreads, importantFindings, testsPassed }) {
  const reasons = [];
  if (pr.isDraft !== false) reasons.push("draft");
  if (pr.isCrossRepository !== false) reasons.push("head is in a fork");
  if (!viewer || pr.author?.login !== viewer) reasons.push(`author is not ${viewer ?? "known"}`);
  if (pr.baseRefName !== defaultBranch) reasons.push(`base is ${pr.baseRefName}, not ${defaultBranch}`);
  if (pr.mergeable !== "MERGEABLE") reasons.push(`not mergeable (${pr.mergeable})`);
  if (!reviewedSha || pr.headRefOid !== reviewedSha) reasons.push("head changed since the review");
  if (unresolvedThreads !== 0) reasons.push(`${unresolvedThreads ?? "unknown number of"} unresolved review thread(s)`);
  if (importantFindings !== 0) reasons.push(`${importantFindings ?? "unknown number of"} important finding(s)`);
  if (!Array.isArray(pr.reviews)) reasons.push("reviews were not fetched");
  if (pr.reviewDecision === "CHANGES_REQUESTED" || changesRequested(pr.reviews ?? [])) reasons.push("a reviewer requested changes");
  if (!Array.isArray(pr.statusCheckRollup)) reasons.push("checks were not fetched");
  for (const c of pr.statusCheckRollup ?? []) {
    const result = c.conclusion || c.state || c.status;
    if (!PASSING.has(result)) reasons.push(`check "${c.name ?? c.context}" is ${result}`);
  }
  if (testsPassed !== "ci" && testsPassed !== "local") reasons.push("no tests have passed on this commit");
  return { ok: reasons.length === 0, reasons };
}

function fail(message, code = 1) {
  console.error(message);
  process.exit(code);
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    fail(`Can't read JSON from ${path}.`);
  }
}

const isMain = () => {
  try {
    return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
};

if (isMain()) {
  const [command, ...rest] = process.argv.slice(2);
  const valueOf = (flag) => (rest.includes(flag) ? rest[rest.indexOf(flag) + 1] : undefined);
  // NaN marks an entry that isn't a PR number.
  const list = (flag) => valueOf(flag)?.split(",").map((s) => (/^#?[1-9]\d*$/.test(s.trim()) ? Number(s.trim().replace("#", "")) : NaN));

  if (command === "parse") {
    const split = rest.indexOf("--");
    try {
      console.log(JSON.stringify(parseTargets(split === -1 ? [] : rest.slice(split + 1), valueOf("--current") ?? null)));
    } catch (e) {
      fail(e.message, 2);
    }
  } else if (command === "order" && rest[0] && valueOf("--default")) {
    if (["--only", "--prefer"].some((flag) => rest.includes(flag) && !list(flag)?.every(Number.isInteger))) fail(USAGE, 2);
    console.log(JSON.stringify(mergeOrder(readJson(rest[0]), valueOf("--default"), { only: list("--only") ?? null, prefer: list("--prefer") ?? [] })));
  } else if (command === "gate" && rest[0]) {
    const result = gate(readJson(rest[0]));
    console.log(JSON.stringify(result));
    process.exit(result.ok ? 0 : 3);
  } else {
    fail(USAGE, 2);
  }
}
