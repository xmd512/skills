#!/usr/bin/env node
// Picks the next workable ticket from a board export. Pure functions + a tiny
// CLI so the same rules drive run mode, the headless runner and the tests.
//
//   gh project item-list <n> --owner <o> --format json --limit 500 > board.json
//   node next-ticket.mjs board.json [--parallel 3] [--config .agent-loops.json] [--json]

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const DEFAULT_STATES = {
  backlog: "Backlog",
  inProgress: "In Progress",
  blocked: "Blocked",
  done: "Done",
  inProduction: "In Production",
};

/** "Depends on: #12, #14" (or "none") anywhere in the body → [12, 14]. Epic refs like "#26 (repo …)" count too. */
export function dependencies(body = "") {
  const line = body.split("\n").find((l) => /\*{0,2}depends on:?\*{0,2}/i.test(l));
  if (!line) return [];
  return [...line.matchAll(/#(\d+)/g)].map((m) => Number(m[1]));
}

/** Unchecked boxes under an "Inputs required" heading mean the human still owes something. */
export function missingInputs(body = "") {
  const lines = body.split("\n");
  const start = lines.findIndex((l) => /^#+\s*inputs required/i.test(l));
  if (start === -1) return [];
  const out = [];
  for (const l of lines.slice(start + 1)) {
    if (/^#+\s/.test(l)) break;
    const m = l.match(/^\s*[-*]\s*\[ \]\s*(.+)$/);
    if (m && !/^none\b/i.test(m[1].trim())) out.push(m[1].trim());
  }
  return out;
}

/** Optional "Touches: src/app/start, src/lib/brief.ts" line → path prefixes, for safe parallelism. */
export function touches(body = "") {
  const line = body.split("\n").find((l) => /^\*{0,2}touches:?\*{0,2}/i.test(l.trim()));
  if (!line) return [];
  return line
    .replace(/^.*?touches:?\*{0,2}/i, "")
    .split(",")
    .map((p) => p.replace(/[`*]/g, "").trim())
    .filter(Boolean);
}

const overlaps = (a, b) => a.some((x) => b.some((y) => x.startsWith(y) || y.startsWith(x)));

/** Normalise `gh project item-list --format json` (or an already-normal list). */
export function normalise(exported) {
  const items = Array.isArray(exported) ? exported : (exported.items ?? []);
  return items.map((i) => ({
    id: i.id,
    number: i.number ?? i.content?.number ?? null,
    title: i.title ?? i.content?.title ?? "",
    url: i.url ?? i.content?.url ?? null,
    type: i.type ?? i.content?.type ?? "Issue",
    status: i.status ?? null,
    labels: i.labels ?? [],
    body: i.body ?? i.content?.body ?? "",
  }));
}

/**
 * Board order is priority order. A ticket is workable when it's in Backlog, is
 * an issue (not a PR or draft), isn't an epic, owes no inputs, and every
 * dependency on this board is Done or In Production.
 */
export function pickNext(items, { states = DEFAULT_STATES, skipLabels = ["epic"] } = {}) {
  const byNumber = new Map(items.filter((i) => i.number != null).map((i) => [i.number, i]));
  const finished = new Set([states.done, states.inProduction]);
  const skipped = [];
  for (const item of items) {
    if (item.status !== states.backlog || item.type !== "Issue") continue;
    if (item.labels.some((l) => skipLabels.includes(String(l).toLowerCase()))) {
      skipped.push({ number: item.number, reason: "epic" });
      continue;
    }
    const inputs = missingInputs(item.body);
    if (inputs.length) {
      skipped.push({ number: item.number, reason: `needs input: ${inputs.join("; ")}` });
      continue;
    }
    const open = dependencies(item.body).filter((n) => byNumber.has(n) && !finished.has(byNumber.get(n).status));
    if (open.length) {
      skipped.push({ number: item.number, reason: `waiting on ${open.map((n) => `#${n}`).join(", ")}` });
      continue;
    }
    return { next: item, skipped };
  }
  return { next: null, skipped };
}

/**
 * Up to `n` tickets that can run at the same time: each is workable, none
 * depends on another in the batch, and their declared Touches don't overlap.
 * A ticket without a Touches line only runs alone, because its blast radius
 * is unknown.
 */
export function pickBatch(items, n, opts = {}) {
  const batch = [];
  let remaining = items;
  let skipped = [];
  while (batch.length < n) {
    const { next, skipped: s } = pickNext(remaining, opts);
    if (batch.length === 0) skipped = s;
    if (!next) break;
    remaining = remaining.filter((i) => i !== next);
    const mine = touches(next.body);
    const clash =
      batch.length > 0 &&
      (mine.length === 0 ||
        batch.some((b) => touches(b.body).length === 0 || overlaps(mine, touches(b.body))) ||
        batch.some((b) => dependencies(next.body).includes(b.number) || dependencies(b.body).includes(next.number)));
    if (!clash) batch.push(next);
  }
  return { batch, skipped };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--"));
  if (!file) {
    console.error("usage: next-ticket.mjs <board.json> [--config .agent-loops.json] [--json]");
    process.exit(2);
  }
  const cfgPath = args.includes("--config") ? args[args.indexOf("--config") + 1] : ".agent-loops.json";
  const cfg = existsSync(cfgPath) ? JSON.parse(readFileSync(cfgPath, "utf8")) : {};
  const opts = { states: { ...DEFAULT_STATES, ...(cfg.states ?? {}) }, skipLabels: cfg.skipLabels ?? ["epic"] };
  const items = normalise(JSON.parse(readFileSync(file, "utf8")));
  const n = args.includes("--parallel") ? Math.max(1, Number(args[args.indexOf("--parallel") + 1]) || 1) : 1;
  const { batch, skipped } = pickBatch(items, n, opts);
  const next = batch[0] ?? null;
  if (args.includes("--json")) {
    const brief = (t) => ({ number: t.number, title: t.title, url: t.url });
    console.log(JSON.stringify({ next: next && brief(next), batch: batch.map(brief), skipped }));
  } else {
    for (const s of skipped) console.error(`skip #${s.number}: ${s.reason}`);
    console.log(next ? `#${next.number} ${next.title}${next.url ? ` ${next.url}` : ""}` : "Nothing workable: every Backlog ticket needs input, waits on another ticket, or is an epic.");
  }
  process.exit(next ? 0 : 3);
}
