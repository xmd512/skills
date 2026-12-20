#!/usr/bin/env node
// Picks the next workable ticket (or a parallel-safe batch) from a board
// export. Pure functions + a tiny CLI so the same rules drive run mode, the
// headless runner and the tests.
//
//   gh project item-list <n> --owner <o> --format json --limit 5000 > board.json
//   node next-ticket.mjs board.json [--repo owner/name] [--parallel 3]
//        [--config .agent-loops.json] [--exclude 12,14] [--json]

import { readFileSync, existsSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const DEFAULT_STATES = {
  backlog: "Backlog",
  inProgress: "In Progress",
  blocked: "Blocked",
  done: "Done",
  inProduction: "In Production",
};

/**
 * @typedef {typeof DEFAULT_STATES} States
 * @typedef {{ statusField?: string; states?: Partial<States>; skipLabels?: string[] }} Config
 */

/**
 * A board item as exported. Project fields arrive under their own names, so
 * any other key may hold one.
 * @typedef {object} ExportedItem
 * @property {string} [id]
 * @property {number | null} [number]
 * @property {string | null} [key]
 * @property {string | null} [repo]
 * @property {string} [title]
 * @property {string | null} [url]
 * @property {string} [type]
 * @property {string | null} [status]
 * @property {string[]} [labels]
 * @property {string} [body]
 * @property {{ number?: number; repository?: string; title?: string; url?: string; type?: string; body?: string }} [content]
 */

/** @typedef {(ExportedItem & Record<string, unknown>)[] | { items?: (ExportedItem & Record<string, unknown>)[] }} BoardExport */

/**
 * @typedef {object} Ticket
 * @property {string} [id]
 * @property {number | null} number
 * @property {string | null} key a Jira or Linear key, when the board has them
 * @property {string | null} repo
 * @property {string} title
 * @property {string | null} url
 * @property {string} type
 * @property {unknown} status the status field as exported; only compared with state names
 * @property {string[]} labels
 * @property {string} body
 */

/**
 * @typedef {{ number: number; body?: string | null; closingIssuesReferences?: { number: number }[] }} OpenPr
 * @typedef {{ number: number | null; reason: string }} Skip
 */

/**
 * @typedef {object} PickOptions
 * @property {States} [states]
 * @property {string[]} [skipLabels]
 * @property {string | null} [repo]
 * @property {(number | null)[]} [exclude]
 * @property {Map<number | null, number>} [unmerged]
 * @property {Set<Ticket>} [considered]
 */

const USAGE =
  "usage: next-ticket.mjs <board.json> [--repo owner/name] [--parallel N] [--config .agent-loops.json] [--exclude 12,14] [--open-prs prs.json] [--json]";

/**
 * "Depends on: #12, #14" (or "none") in the body → [12, 14]. A line that starts
 * with "Depends on" wins over prose mentioning it; "Related:" references and
 * "does not wait on #n" notes aren't dependencies.
 */
export function dependencies(body = "") {
  const lines = body.split(/\r?\n/);
  // A label or heading wins over prose that happens to say "depends on".
  let at = lines.findIndex((l) => /^\s*(?:#+\s*|[-*]\s+)?\*{0,2}depends on\b/i.test(l));
  const explicit = at !== -1;
  if (!explicit) at = lines.findIndex((l) => /depends on/i.test(l));
  if (at === -1) return [];
  let written = lines[at].replace(/^.*?depends on\b[\s:*]*/i, "");
  if (!written.trim()) {
    // "## Depends on" or "**Depends on:**" with the references underneath.
    const listed = [];
    for (const l of lines.slice(at + 1)) {
      if (!l.trim()) continue;
      if (!/^\s*(?:[-*]\s|\d+\.\s|#\d|[A-Z][A-Z0-9]+-\d)/.test(l)) break;
      listed.push(l.replace(/^\s*(?:[-*]|\d+\.)\s+/, ""));
    }
    written = listed.join(" ");
  }
  const value = written
    .split(/\brelated\b\**:/i)[0]
    .replace(/\([^)]*\b(?:not|doesn't) (?:wait|depend)[^)]*\)/gi, "");
  if (/^none\b/i.test(value)) return [];
  // "#12" → 12; a Jira or Linear key like "PROJ-12" stays a string.
  // Keys count only on an explicit line: prose is full of "UTF-8" and "HTML-5".
  return [...value.matchAll(/#(\d+)|\b([A-Z][A-Z0-9]+-\d+)\b/g)]
    .filter((m) => m[1] || explicit)
    .map((m) => (m[1] ? Number(m[1]) : m[2]));
}

/** Unchecked boxes under an "Inputs required" heading mean the human still owes something. */
export function missingInputs(body = "") {
  const lines = body.split(/\r?\n/);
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
  const line = body.split(/\r?\n/).find((l) => /^\*{0,2}touches:?\*{0,2}/i.test(l.trim()));
  if (!line) return [];
  return line
    .replace(/^.*?touches:?\*{0,2}/i, "")
    .split(",")
    .map(pathPrefix)
    .filter((p) => p !== null);
}

/**
 * "./src/app/**" → "src/app". A leading glob gives "", which overlaps everything.
 * @param {string} written
 */
function pathPrefix(written) {
  const path = written.replace(/`/g, "").trim().replace(/^\.\//, "");
  if (!path) return null;
  const parts = path.split("/");
  const glob = parts.findIndex((part) => /[*?[{]/.test(part));
  return (glob === -1 ? parts : parts.slice(0, glob)).join("/");
}

/** @type {(a: string[], b: string[]) => boolean} */
const overlaps = (a, b) => a.some((x) => b.some((y) => x.startsWith(y) || y.startsWith(x)));

/**
 * Normalise `gh project item-list --format json` (or an already-normal list).
 * gh keys field values by the field name with its first letter lowercased
 * ("Dev Status" arrives as `dev Status`), so the key is matched ignoring case.
 * @param {BoardExport} exported
 * @param {{ statusField?: string }} [options]
 * @returns {Ticket[]}
 */
export function normalise(exported, { statusField = "Status" } = {}) {
  const items = Array.isArray(exported) ? exported : (exported.items ?? []);
  const key = statusField.toLowerCase();
  return items.map((i) => ({
    id: i.id,
    number: i.number ?? i.content?.number ?? null,
    key: i.key ?? null,
    repo: i.repo ?? i.content?.repository ?? null,
    title: i.title ?? i.content?.title ?? "",
    url: i.url ?? i.content?.url ?? null,
    type: i.type ?? i.content?.type ?? "Issue",
    status: i[String(Object.keys(i).find((k) => k.toLowerCase() === key))] ?? i.status ?? null,
    labels: i.labels ?? [],
    body: i.body ?? i.content?.body ?? "",
  }));
}

/**
 * Issue number → the open PR that still closes it, from
 * `gh pr list --state open --json number,body,closingIssuesReferences`.
 * The body is read too: GitHub lists no closing issues for a stacked PR.
 * @param {OpenPr[]} [prs]
 */
export function unmergedWork(prs = []) {
  /** @type {Map<number, number>} */
  const out = new Map();
  for (const pr of prs) {
    const linked = (pr.closingIssuesReferences ?? []).map((i) => i.number);
    const written = [...String(pr.body ?? "").matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+#(\d+)/gi)].map((m) => Number(m[1]));
    for (const n of [...linked, ...written]) out.set(n, pr.number);
  }
  return out;
}

/** @type {(repo: string | null, number: number | null) => string} */
const keyOf = (repo, number) => `${repo ?? ""}#${number}`;

/**
 * GitHub owner and repo names ignore case. An item without a repo matches any.
 * @type {(item: Ticket, repo: string | null) => boolean}
 */
const inRepo = (item, repo) => !repo || !item.repo || item.repo.toLowerCase() === repo.toLowerCase();

/**
 * Board order is priority order. A ticket is workable when it's in Backlog, is
 * an issue (not a PR or draft), belongs to `repo` (if given), isn't an epic or
 * excluded, owes no inputs, and every dependency on this board (same repo) is
 * In Production, or Done with no open PR still closing it (`unmerged`).
 * @param {Ticket[]} items
 * @param {PickOptions} [options]
 * @returns {{ next: Ticket | null; skipped: Skip[] }}
 */
export function pickNext(items, { states = DEFAULT_STATES, skipLabels = ["epic"], repo = null, exclude = [], unmerged = new Map(), considered = new Set() } = {}) {
  /** @type {Map<string, Ticket>} */
  const byKey = new Map(items.filter((i) => i.number != null).map((i) => [keyOf(i.repo, i.number), i]));
  for (const i of items) if (i.key) byKey.set(i.key, i);
  /** @param {Ticket} item @param {string | number} ref */
  const find = (item, ref) => byKey.get(typeof ref === "string" ? ref : keyOf(item.repo, ref));
  /** @param {string} key */
  const project = (key) => key.slice(0, key.lastIndexOf("-"));
  const projects = new Set(items.filter((i) => i.key).map((i) => project(/** @type {string} */ (i.key))));
  /** @param {string | number} ref */
  const label = (ref) => (typeof ref === "string" ? ref : `#${ref}`);
  /** @param {Ticket} dep */
  const finished = (dep) => dep.status === states.inProduction || (dep.status === states.done && !unmerged.has(dep.number));
  /** @type {Skip[]} */
  const skipped = [];
  for (const item of items) {
    if (item.status !== states.backlog || item.type !== "Issue" || considered.has(item)) continue;
    if (!inRepo(item, repo)) continue;
    if (exclude.includes(item.number)) {
      skipped.push({ number: item.number, reason: "failed twice in earlier runs" });
      continue;
    }
    if (item.labels.some((l) => skipLabels.includes(String(l).toLowerCase()))) {
      skipped.push({ number: item.number, reason: "epic" });
      continue;
    }
    const inputs = missingInputs(item.body);
    if (inputs.length) {
      skipped.push({ number: item.number, reason: `needs input: ${inputs.join("; ")}` });
      continue;
    }
    const open = dependencies(item.body).filter((n) => {
      const dep = find(item, n);
      // A missing key from one of this board's projects blocks; anything else we can't find is ignored.
      return dep ? !finished(dep) : typeof n === "string" && projects.has(project(n));
    });
    if (open.length) {
      /** @param {string | number} n */
      const why = (n) => (find(item, n)?.status === states.done ? `${label(n)} (PR #${unmerged.get(/** @type {Ticket} */ (find(item, n)).number)} not merged)` : label(n));
      skipped.push({ number: item.number, reason: `waiting on ${open.map(why).join(", ")}` });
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
 * @param {Ticket[]} items
 * @param {number} n
 * @param {PickOptions} [opts]
 */
export function pickBatch(items, n, opts = {}) {
  /** @type {Ticket[]} */
  const batch = [];
  // Every item stays visible to dependency lookups, so a ticket left out for a
  // clash still blocks the tickets that depend on it.
  /** @type {Set<Ticket>} */
  const considered = new Set();
  /** @type {Skip[]} */
  let skipped = [];
  while (batch.length < n) {
    const { next, skipped: s } = pickNext(items, { ...opts, considered });
    if (batch.length === 0) skipped = s;
    if (!next) break;
    considered.add(next);
    const mine = touches(next.body);
    const clash =
      batch.length > 0 &&
      (mine.length === 0 || batch.some((b) => touches(b.body).length === 0 || overlaps(mine, touches(b.body))));
    if (!clash) batch.push(next);
  }
  return { batch, skipped };
}

/** @param {string} message @returns {never} */
function fail(message, code = 1) {
  console.error(message);
  process.exit(code);
}

/** @param {string} path @param {string} what */
function readJson(path, what) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    fail(`Can't read ${what} at ${path}.`);
  }
  try {
    return JSON.parse(text);
  } catch {
    fail(`${what} at ${path} is not valid JSON.`);
  }
}

// argv[1] keeps symlinks and import.meta.url resolves them.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  /** @param {string} flag */
  const valueOf = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  const flagsWithValues = new Set(["--repo", "--parallel", "--config", "--exclude", "--open-prs"]);
  const file = args.find((a, i) => !a.startsWith("--") && !flagsWithValues.has(args[i - 1]));
  if (!file) fail(USAGE, 2);

  let n = 1;
  if (args.includes("--parallel")) {
    n = Number(valueOf("--parallel"));
    if (!Number.isInteger(n) || n < 1) fail("--parallel needs a positive integer, e.g. --parallel 3", 2);
  }
  const cfgPath = valueOf("--config") ?? ".agent-loops.json";
  /** @type {Config} */
  const cfg = existsSync(cfgPath) ? readJson(cfgPath, "Config") : {};
  const exclude = (valueOf("--exclude") ?? "")
    .split(",")
    .map(Number)
    .filter((x) => Number.isInteger(x) && x > 0);

  const items = normalise(readJson(file, "Board export"), { statusField: cfg.statusField ?? "Status" });
  const opts = {
    states: { ...DEFAULT_STATES, ...(cfg.states ?? {}) },
    skipLabels: cfg.skipLabels ?? ["epic"],
    repo: valueOf("--repo") ?? null,
    exclude,
    unmerged: valueOf("--open-prs") ? unmergedWork(readJson(/** @type {string} */ (valueOf("--open-prs")), "Open PR list")) : new Map(),
  };
  const { batch, skipped } = pickBatch(items, n, opts);
  const next = batch[0] ?? null;
  const backlog = items.filter((i) => i.status === opts.states.backlog && inRepo(i, opts.repo));

  if (args.includes("--json")) {
    /** @param {Ticket} t */
    const brief = (t) => ({ number: t.number, title: t.title, url: t.url, repo: t.repo });
    console.log(JSON.stringify({ next: next && brief(next), batch: batch.map(brief), skipped }));
  } else {
    for (const s of skipped) console.error(`skip #${s.number}: ${s.reason}`);
    if (next) console.log(batch.map((t) => `#${t.number} ${t.title}${t.url ? ` ${t.url}` : ""}`).join("\n"));
    else if (backlog.length === 0) console.log(`Nothing workable: no Backlog tickets ("${opts.states.backlog}").`);
    else console.log("Nothing workable: every Backlog ticket needs input, waits on another ticket, failed twice, or is an epic.");
  }
  process.exit(next ? 0 : 3);
}
