#!/usr/bin/env node
// Reads LLM billing/usage CSV exports and reports where the money goes.
// Zero dependencies, read-only: it never writes files or sends data anywhere.
// Every figure it prints is computed from the input rows; nothing is estimated.
//
//   node analyze.mjs <file.csv>... [--json] [--group team,model]
//                    [--map field=Column]... [--top-tier <regex>]
//
// Exit codes: 0 ok, 1 error (bad file or data), 2 usage.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";

/** Waste heuristic thresholds. Documented in references/heuristics.md. */
export const THRESHOLDS = Object.freeze({
  topTierMinShare: 10, // % of total spend on one top-tier model before it is flagged
  shortOutputTokens: 500, // average output tokens per request at or below which output counts as short
  cacheMinInputTokens: 1_000_000, // input tokens on a model before zero cache reads matter
  cacheMinInputPerRequest: 2_000, // average input tokens per request that suggests a large, repeatable prompt
  spikeMultiplier: 3, // a day at or above this multiple of the trailing median is a spike
  spikeWindowDays: 7, // trailing window for the median
  spikeMinHistoryDays: 3, // days of history needed before spikes are judged
  spikeMinCost: 10, // ignore spikes on days cheaper than this
  errorRateMax: 5, // % of requests that errored before it is flagged
  reportDayLimit: 14, // the text report lists every day up to this many, otherwise the most expensive days
});

/** Default pattern for top-tier (most expensive) model families. Override with --top-tier. */
export const TOP_TIER = /opus|gpt-4\.5|gpt-4(?![o.\d])|gpt-5(?!.*(?:mini|nano))|(?:^|[^\w])o[13](?!-mini)(?:\b|$)|gemini[\w.-]*-(?:pro|ultra)|mistral-large/i;

/**
 * Canonical fields and the normalised header names (lowercase, non-alphanumerics as "_")
 * that map to them, in priority order. Sources per provider: references/providers.md.
 */
export const ALIASES = {
  cost: ["cost", "cost_usd", "costinusd", "cost_in_usd", "total_cost", "amount", "amount_usd", "usd", "spend", "spend_usd", "total", "total_usd",
    "costinbillingcurrency", "cost_in_billing_currency", "line_item_unblended_cost", "line_item_net_unblended_cost", "pretaxcost", "amount_value"],
  model: ["model", "model_name", "model_id", "model_group", "model_version", "model_family", "deployment", "deployment_name"],
  team: ["team", "team_name", "team_alias", "team_id", "group", "department", "cost_center", "costcenter",
    "project", "project_name", "project_id", "workspace", "workspace_name", "workspace_id",
    "api_key", "api_key_name", "api_key_alias", "key_alias", "key_name", "api_key_id",
    "resourcegroup", "resource_group", "subscriptionname", "line_item_usage_account_id", "user", "user_id", "account_id"],
  use_case: ["use_case", "usecase", "feature", "application", "workload", "purpose", "tag", "tags", "app"],
  date: ["date", "day", "usage_date", "date_utc", "timestamp", "time", "created_at", "start_time", "starttime", "start_date",
    "starting_at", "bucket_start", "usage_start_time", "line_item_usage_start_date", "usagedatetime"],
  input_tokens: ["input_tokens", "uncached_input_tokens", "input_uncached_tokens", "prompt_tokens"],
  output_tokens: ["output_tokens", "completion_tokens"],
  cache_read: ["cache_read_tokens", "cache_read_input_tokens", "input_cached_tokens", "cached_input_tokens", "cached_tokens", "cache_read"],
  cache_creation: ["cache_creation_tokens", "cache_creation_input_tokens", "input_cache_write_tokens", "cache_write_tokens", "cache_write", "cache_creation"],
  requests: ["requests", "num_model_requests", "request_count", "num_requests", "requests_count"],
  errors: ["errors", "error_count", "num_errors", "failed_requests", "failures"],
  currency: ["currency", "currency_code", "billing_currency", "billingcurrency", "line_item_currency_code", "amount_currency"],
};

const REPORTED_FIELDS = ["cost", "model", "team", "use_case", "date", "input_tokens", "output_tokens", "cache_read", "cache_creation", "requests", "errors"];
const EFFECT = {
  cost: "no spend figures",
  model: "spend by model and the model-tier and caching checks skipped",
  team: "spend by team, project or key skipped",
  use_case: "spend by use case skipped",
  date: "spend by day and the runaway check skipped",
  input_tokens: "caching check skipped",
  output_tokens: "short-output evidence for the model-tier check skipped",
  cache_read: "caching check skipped",
  cache_creation: "cache-write totals skipped",
  requests: "per-request averages and error rate skipped",
  errors: "error-rate check skipped",
};
export const DIMENSIONS = ["team", "model", "use_case", "day"];
const FIELD_OF = { team: "team", model: "model", use_case: "use_case", day: "date" };

export class UsageError extends Error {}
export class DataError extends Error {}

const normalise = (h) => h.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const round1 = (n) => Math.round((n + Number.EPSILON) * 10) / 10;
const money = (n) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const int = (n) => n.toLocaleString("en-US");

/** RFC 4180 CSV parser: quoted fields, "" escapes, commas and newlines in quotes, CRLF, BOM. */
export function parseCsv(text) {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  const endRow = () => {
    row.push(field);
    field = "";
    if (row.length > 1 || row[0] !== "") rows.push(row);
    row = [];
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") endRow();
    else if (c === "\r") { endRow(); if (src[i + 1] === "\n") i++; }
    else field += c;
  }
  if (quoted) throw new DataError("unterminated quote in CSV");
  endRow();
  return rows;
}

/** Map headers to canonical fields. `overrides` is { field: "Exact Header" }. */
export function mapColumns(headers, overrides = {}) {
  const byNorm = new Map();
  for (const h of headers) if (!byNorm.has(normalise(h))) byNorm.set(normalise(h), h);
  const mapping = {};
  const used = new Set();
  for (const [field, header] of Object.entries(overrides)) {
    if (!headers.includes(header)) throw new UsageError(`--map ${field}=${header}: no column named "${header}" (columns: ${headers.join(", ")})`);
    mapping[field] = header;
    used.add(header);
  }
  for (const [field, aliases] of Object.entries(ALIASES)) {
    if (mapping[field]) continue;
    const h = aliases.map((a) => byNorm.get(a)).find((x) => x && !used.has(x));
    if (h) { mapping[field] = h; used.add(h); }
  }
  return { mapping, missing: REPORTED_FIELDS.filter((f) => !mapping[f]) };
}

/** Read one CSV file into { file, mapping, missing, records }. */
export function loadFile(path, overrides = {}) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (e) {
    if (e.code === "ENOENT") throw new DataError(`file not found: ${path}`);
    if (e.code === "EISDIR") throw new DataError(`not a file: ${path}`);
    throw new DataError(`cannot read ${path}: ${e.code ?? e.message}`);
  }
  let rows;
  try {
    rows = parseCsv(text);
  } catch (e) {
    throw new DataError(`${basename(path)}: ${e.message}`);
  }
  if (rows.length === 0) throw new DataError(`${basename(path)}: file is empty`);
  const [headers, ...body] = rows;
  const records = body.map((cells) => Object.fromEntries(headers.map((h, i) => [h, cells[i] ?? ""])));
  return { file: basename(path), ...mapColumns(headers, overrides), records };
}

/** Parse a money or count cell. Returns null when it isn't a number. */
export function parseNumber(raw) {
  let s = String(raw ?? "").trim();
  if (s === "") return null;
  let sign = 1;
  if (/^\(.*\)$/.test(s)) { sign = -1; s = s.slice(1, -1); }
  s = s.replace(/[$€£¥\s,]|USD|EUR|GBP/gi, "");
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  return sign * Number(s);
}

/** Normalise a date or timestamp cell to YYYY-MM-DD, or null. */
export function parseDate(raw) {
  const s = String(raw ?? "").trim();
  const iso = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  if (/^\d{10}(\d{3})?$/.test(s)) return new Date(Number(s) * (s.length === 10 ? 1000 : 1)).toISOString().slice(0, 10);
  const d = new Date(s);
  if (!s || Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function breakdown(rows, keyOf, total, sortByKey = false) {
  const acc = new Map();
  for (const r of rows) acc.set(keyOf(r), (acc.get(keyOf(r)) ?? 0) + r.cost);
  const out = [...acc].map(([key, cost]) => ({ key, cost: round2(cost), share: total ? round1((cost / total) * 100) : 0 }));
  return out.sort(sortByKey ? (a, b) => a.key.localeCompare(b.key) : (a, b) => b.cost - a.cost || a.key.localeCompare(b.key));
}

function sumBy(rows, keyOf) {
  const acc = new Map();
  for (const r of rows) {
    const k = keyOf(r);
    const a = acc.get(k) ?? { cost: 0, input: 0, output: 0, cacheRead: 0, requests: 0, errors: 0 };
    a.cost += r.cost; a.input += r.input ?? 0; a.output += r.output ?? 0; a.cacheRead += r.cacheRead ?? 0;
    a.requests += r.requests ?? 0; a.errors += r.errors ?? 0;
    acc.set(k, a);
  }
  return acc;
}

/**
 * Analyse loaded files. Pure: same input, same output.
 * opts.group: dimensions to combine, e.g. ["team", "model"]. opts.topTier: RegExp.
 */
/** The legacy cost_report export: an `amount` column next to `cost_type`. */
const isAnthropicCostReport = (f) => {
  const headers = Object.keys(f.records[0] ?? {}).map((h) => h.toLowerCase());
  return f.mapping.cost?.toLowerCase() === "amount" && headers.includes("cost_type");
};

export function analyze(files, opts = {}) {
  const topTier = opts.topTier ?? TOP_TIER;
  const has = (field) => files.every((f) => f.mapping[field]);
  const hasAny = (field) => files.some((f) => f.mapping[field]);
  for (const f of files) if (!f.mapping.cost) throw new DataError(`${f.file}: no cost column found (looked for ${ALIASES.cost.slice(0, 6).join(", ")}, ...). Pass --map cost="<column>"`);

  const rows = [];
  let skipped = 0;
  let invalidDates = 0;
  const currencies = new Set();
  const converted = [];
  for (const f of files) {
    const m = f.mapping;
    const usdHeader = /usd/i.test(m.cost);
    // Anthropic's cost report gives `amount` in the currency's lowest unit (cents).
    const inCents = isAnthropicCostReport(f);
    if (inCents) converted.push(f.file);
    for (const rec of f.records) {
      const raw = parseNumber(rec[m.cost]);
      if (raw === null) { skipped++; continue; }
      const cost = inCents ? raw / 100 : raw;
      const num = (field) => (m[field] ? parseNumber(rec[m[field]]) ?? 0 : null);
      const label = (field) => (m[field] ? String(rec[m[field]]).trim() || "(blank)" : null);
      let date = null;
      if (m.date) { date = parseDate(rec[m.date]); if (!date) invalidDates++; }
      if (m.currency && String(rec[m.currency]).trim()) currencies.add(String(rec[m.currency]).trim().toUpperCase());
      else if (usdHeader) currencies.add("USD");
      rows.push({ cost, model: label("model"), team: label("team"), use_case: label("use_case"), date,
        input: num("input_tokens"), output: num("output_tokens"), cacheRead: num("cache_read"), cacheWrite: num("cache_creation"),
        requests: num("requests"), errors: num("errors") });
    }
  }
  if (currencies.size > 1) throw new DataError(`mixed currencies (${[...currencies].join(", ")}); split the files by currency and run once per currency`);

  const totalRaw = rows.reduce((s, r) => s + r.cost, 0);
  const total = { cost: round2(totalRaw) };
  for (const [k, field] of [["input", "input_tokens"], ["output", "output_tokens"], ["cacheRead", "cache_read"], ["cacheWrite", "cache_creation"], ["requests", "requests"], ["errors", "errors"]]) {
    if (hasAny(field)) total[k] = rows.reduce((s, r) => s + (r[k] ?? 0), 0);
  }

  const dated = rows.filter((r) => r.date);
  const days = [...new Set(dated.map((r) => r.date))].sort();
  const keyFns = { team: (r) => r.team, model: (r) => r.model, use_case: (r) => r.use_case, day: (r) => r.date ?? "(no date)" };

  const breakdowns = {};
  for (const dim of DIMENSIONS) if (has(FIELD_OF[dim])) breakdowns[dim] = breakdown(rows, keyFns[dim], totalRaw, dim === "day");
  if (opts.group?.length > 1 && opts.group.every((d) => has(FIELD_OF[d]))) {
    breakdowns[opts.group.join("+")] = breakdown(rows, (r) => opts.group.map((d) => keyFns[d](r)).join(" / "), totalRaw);
  }

  // --- Waste heuristics (see references/heuristics.md) ---
  const waste = [];
  const notChecked = [];
  const need = (check, fields) => {
    const absent = fields.filter((f) => !has(f));
    if (absent.length) notChecked.push({ check, needs: absent.join(", ") });
    return absent.length === 0;
  };

  if (need("model-tier", ["model"])) {
    const canAvg = has("requests") && has("output_tokens");
    for (const [model, a] of sumBy(rows, (r) => r.model)) {
      const share = totalRaw ? round1((a.cost / totalRaw) * 100) : 0;
      if (!topTier.test(model) || share < THRESHOLDS.topTierMinShare) continue;
      const avgOutputPerRequest = canAvg && a.requests ? Math.round(a.output / a.requests) : null;
      if (avgOutputPerRequest !== null && avgOutputPerRequest > THRESHOLDS.shortOutputTokens) continue;
      waste.push({ type: "model-tier", model, cost: round2(a.cost), share, avgOutputPerRequest });
    }
  }

  if (need("no-caching", ["model", "input_tokens", "cache_read"])) {
    const perReq = has("requests");
    for (const [model, a] of sumBy(rows, (r) => r.model)) {
      if (a.cacheRead > 0 || a.input < THRESHOLDS.cacheMinInputTokens) continue;
      const avgInputPerRequest = perReq && a.requests ? Math.round(a.input / a.requests) : null;
      if (avgInputPerRequest !== null && avgInputPerRequest < THRESHOLDS.cacheMinInputPerRequest) continue;
      waste.push({ type: "no-caching", model, cost: round2(a.cost), inputTokens: a.input, cacheRead: 0, avgInputPerRequest });
    }
  }

  if (need("runaway", ["date"])) {
    const byTeam = has("team");
    const series = new Map();
    for (const r of dated) {
      const g = byTeam ? r.team : "total";
      const s = series.get(g) ?? new Map();
      s.set(r.date, (s.get(r.date) ?? 0) + r.cost);
      series.set(g, s);
    }
    for (const [group, s] of series) {
      const cost = days.map((d) => s.get(d) ?? 0);
      for (let i = THRESHOLDS.spikeMinHistoryDays; i < days.length; i++) {
        const med = median(cost.slice(Math.max(0, i - THRESHOLDS.spikeWindowDays), i));
        if (cost[i] < THRESHOLDS.spikeMinCost || med <= 0 || cost[i] < THRESHOLDS.spikeMultiplier * med) continue;
        waste.push({ type: "runaway", group, date: days[i], cost: round2(cost[i]), median: round2(med), ratio: round1(cost[i] / med) });
      }
    }
  }

  if (need("errors", ["requests", "errors"])) {
    const by = has("team") ? "team" : has("model") ? "model" : null;
    for (const [group, a] of sumBy(rows, (r) => (by ? r[by] : "all requests"))) {
      if (!a.requests) continue;
      const errorRate = round1((a.errors / a.requests) * 100);
      if (errorRate >= THRESHOLDS.errorRateMax) waste.push({ type: "errors", group, errors: a.errors, requests: a.requests, errorRate, cost: round2(a.cost) });
    }
  }

  const missing = REPORTED_FIELDS.map((field) => ({ field, files: files.filter((f) => !f.mapping[field]).map((f) => f.file), effect: EFFECT[field] }))
    .filter((m) => m.files.length)
    .map((m) => (m.files.length < files.length ? { ...m, effect: `${m.effect} (column absent from some files)` } : m));

  return {
    files: files.map((f) => ({ file: f.file, rows: f.records.length, columns: f.mapping })),
    rows: rows.length,
    skipped,
    invalidDates,
    converted,
    currency: currencies.size === 1 ? [...currencies][0] : null,
    period: days.length ? { from: days[0], to: days.at(-1), days: days.length } : null,
    total,
    breakdowns,
    waste,
    notChecked,
    missing,
  };
}

const LABEL = { team: "team / project / key", model: "model", use_case: "use case", day: "day" };

/** Render an analysis as a plain-text report. Prints only values present in `a`. */
export function formatReport(a) {
  const out = [];
  const cur = a.currency ? ` ${a.currency}` : "";
  out.push("AI spend report");
  out.push(`Files: ${a.files.map((f) => `${f.file} (${int(f.rows)} rows)`).join(", ")}`);
  if (a.skipped) out.push(`Skipped rows with no numeric cost: ${int(a.skipped)}`);
  if (a.invalidDates) out.push(`Rows with an unreadable date: ${int(a.invalidDates)}`);
  if (a.converted.length) out.push(`Converted from cents (Anthropic cost report): ${a.converted.join(", ")}`);
  if (a.period) out.push(`Period: ${a.period.from} to ${a.period.to} (${int(a.period.days)} days with data)`);
  out.push(`Total: ${money(a.total.cost)}${cur}${a.currency ? "" : " (currency not stated in the data)"}`);
  const usage = [["input", "input"], ["output", "output"], ["cacheRead", "cache read"], ["cacheWrite", "cache write"], ["requests", "requests"], ["errors", "errors"]]
    .filter(([k]) => a.total[k] !== undefined).map(([k, l]) => `${l} ${int(a.total[k])}`);
  if (usage.length) out.push(`Tokens and requests: ${usage.join(" · ")}`);

  for (const [dim, rows] of Object.entries(a.breakdowns)) {
    let list = rows;
    let note = "";
    if (dim === "day" && rows.length > THRESHOLDS.reportDayLimit) {
      list = [...rows].sort((x, y) => y.cost - x.cost).slice(0, THRESHOLDS.reportDayLimit);
      note = `, the ${int(THRESHOLDS.reportDayLimit)} most expensive of ${int(rows.length)}`;
    }
    const col = a.files.length === 1 && FIELD_OF[dim] ? a.files[0].columns[FIELD_OF[dim]] : null;
    out.push("", `By ${LABEL[dim] ?? dim.replace("+", " + ")}${col ? ` (column "${col}")` : ""}${note}`);
    const w = Math.max(...list.map((r) => r.key.length), 4);
    for (const r of list) out.push(`  ${r.key.padEnd(w)}  ${money(r.cost).padStart(12)}  ${String(r.share).padStart(5)}%`);
  }

  out.push("", "Likely waste");
  if (!a.waste.length) out.push("  None found by the checks that could run.");
  for (const w of a.waste) {
    if (w.type === "model-tier") {
      const ev = w.avgOutputPerRequest !== null
        ? `averaging ${int(w.avgOutputPerRequest)} output tokens per request (short: at most ${int(THRESHOLDS.shortOutputTokens)})`
        : "output length per request not checkable (needs requests and output_tokens)";
      out.push(`- model-tier: ${w.model} is a top-tier model with ${money(w.cost)}${cur} (${w.share}% of spend), ${ev}. Check whether a smaller tier handles these tasks.`);
    } else if (w.type === "no-caching") {
      const per = w.avgInputPerRequest !== null ? ` (${int(w.avgInputPerRequest)} per request)` : "";
      out.push(`- no-caching: ${w.model} read ${w.cacheRead} cached tokens across ${int(w.inputTokens)} input tokens${per}, costing ${money(w.cost)}${cur}. Enable prompt caching for repeated prefixes.`);
    } else if (w.type === "runaway") {
      out.push(`- runaway: ${w.group} spent ${money(w.cost)}${cur} on ${w.date}, ${w.ratio}x its trailing ${int(THRESHOLDS.spikeWindowDays)}-day median of ${money(w.median)}${cur}.`);
    } else if (w.type === "errors") {
      out.push(`- errors: ${w.group} had ${int(w.errors)} errors in ${int(w.requests)} requests (${w.errorRate}%, threshold ${THRESHOLDS.errorRateMax}%). Check retries and failing jobs.`);
    }
  }
  if (a.notChecked.length) {
    out.push("", "Checks not run (missing columns)");
    for (const n of a.notChecked) out.push(`- ${n.check}: needs ${n.needs}`);
  }
  if (a.missing.length) {
    out.push("", "Columns not found");
    for (const m of a.missing) out.push(`- ${m.field}: ${m.effect}${a.files.length > 1 ? ` [${m.files.join(", ")}]` : ""}`);
  }
  return out.join("\n");
}

const USAGE = "usage: node analyze.mjs <file.csv>... [--json] [--group team,model] [--map field=Column]... [--top-tier <regex>]";

/** Parse argv; returns { files, json, group, overrides, topTier } or throws UsageError. */
export function parseArgs(argv) {
  const opts = { files: [], json: false, group: [], overrides: {}, topTier: undefined };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      if (i + 1 >= argv.length) throw new UsageError(`${a} needs a value`);
      return argv[++i];
    };
    if (a === "--json") opts.json = true;
    else if (a === "--help" || a === "-h") throw new UsageError("help");
    else if (a === "--group") {
      opts.group = value().split(",").map((s) => s.trim()).filter(Boolean);
      const bad = opts.group.filter((d) => !DIMENSIONS.includes(d));
      if (bad.length || !opts.group.length) throw new UsageError(`--group accepts ${DIMENSIONS.join(", ")}; got "${bad.join(",")}"`);
    } else if (a === "--map") {
      const m = value().match(/^([a-z_]+)=(.+)$/);
      if (!m || !(m[1] in ALIASES)) throw new UsageError(`--map expects field=Column with field one of ${Object.keys(ALIASES).join(", ")}`);
      opts.overrides[m[1]] = m[2];
    } else if (a === "--top-tier") {
      try { opts.topTier = new RegExp(value(), "i"); } catch { throw new UsageError("--top-tier is not a valid regular expression"); }
    } else if (a.startsWith("-")) throw new UsageError(`unknown option ${a}`);
    else opts.files.push(a);
  }
  if (!opts.files.length) throw new UsageError("no CSV file given");
  return opts;
}

/** CLI entry as a pure function: returns { code, stdout, stderr }. */
export function run(argv) {
  try {
    const o = parseArgs(argv);
    const a = analyze(o.files.map((f) => loadFile(f, o.overrides)), { group: o.group, topTier: o.topTier });
    return { code: 0, stdout: o.json ? JSON.stringify(a, null, 2) : formatReport(a), stderr: "" };
  } catch (e) {
    if (e instanceof UsageError) return e.message === "help" ? { code: 0, stdout: USAGE, stderr: "" } : { code: 2, stdout: "", stderr: `${e.message}\n${USAGE}` };
    return { code: 1, stdout: "", stderr: `error: ${e?.message ?? String(e)}` };
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const r = run(process.argv.slice(2));
  if (r.stdout) process.stdout.write(`${r.stdout}\n`);
  if (r.stderr) process.stderr.write(`${r.stderr}\n`);
  process.exitCode = r.code;
}
