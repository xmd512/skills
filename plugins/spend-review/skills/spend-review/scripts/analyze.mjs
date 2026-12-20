#!/usr/bin/env node
// Reads LLM billing/usage CSV exports and reports where the money goes.
// Zero dependencies, read-only: it never writes files or sends data anywhere.
// Every figure it prints is computed from the input rows; nothing is estimated.
//
//   node analyze.mjs <file.csv>... [--json] [--group team,model]
//                    [--map field=Column]... [--top-tier <regex>]
//                    [--cost-unit cents|dollars] [--date-order dmy|mdy]
//
// Exit codes: 0 ok, 1 error (bad file or data), 2 usage.
import { readFileSync, realpathSync } from "node:fs";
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
  cost: ["cost", "costinbillingcurrency", "cost_in_billing_currency", "cost_usd", "costinusd", "cost_in_usd", "total_cost", "amount", "amount_usd", "usd", "spend", "spend_usd", "total_usd",
    "line_item_unblended_cost", "line_item_net_unblended_cost", "pretaxcost", "amount_value"],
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

/**
 * Canonical field to the header that holds it; a field with no column is absent.
 * @typedef {Record<string, string>} Mapping
 */
/** @typedef {Record<string, string>} CsvRecord One data row, keyed by header. */

/**
 * One loaded CSV file. `lines` and `longRows` are source line numbers.
 * @typedef {object} UsageFile
 * @property {string} file
 * @property {Mapping} mapping
 * @property {string[]} [missing]
 * @property {CsvRecord[]} records
 * @property {number[]} [lines]
 * @property {number[]} [longRows]
 */

/**
 * @typedef {object} AnalyzeOptions
 * @property {string[]} [group]
 * @property {RegExp} [topTier]
 * @property {string} [costUnit] "cents" or "dollars"
 * @property {string} [dateOrder] "dmy" or "mdy"
 */

/**
 * @typedef {object} ParsedArgs
 * @property {string[]} files
 * @property {boolean} json
 * @property {string[]} group
 * @property {Record<string, string>} overrides
 * @property {RegExp | undefined} topTier
 * @property {string} [costUnit]
 * @property {string} [dateOrder]
 */

/**
 * One billing row. Labels are null when the file has no such column;
 * counts are null for a blank cell and undefined when the column is absent.
 * @typedef {object} Row
 * @property {number} cost
 * @property {string | null} model
 * @property {string | null} team
 * @property {string | null} use_case
 * @property {string | null} date
 * @property {number | null | undefined} input
 * @property {number | null | undefined} output
 * @property {number | null | undefined} cacheRead
 * @property {number | null | undefined} cacheWrite
 * @property {number | null | undefined} requests
 * @property {number | null | undefined} errors
 */

/** @typedef {{ cost: number, input: number, output: number, cacheRead: number, requests: number, errors: number, gaps: Set<string> }} Sums */
/** @typedef {{ cost: number, input?: number, output?: number, cacheRead?: number, cacheWrite?: number, requests?: number, errors?: number }} Totals */
/** @typedef {{ key: string, cost: number, share: number }} BreakdownEntry */
/** @typedef {{ file: string, line: number, counted: boolean }} TotalRow */

/**
 * @typedef {{ type: "model-tier", model: string, cost: number, share: number, avgOutputPerRequest: number | null }
 *   | { type: "no-caching", model: string, cost: number, inputTokens: number, cacheRead: number, avgInputPerRequest: number | null }
 *   | { type: "runaway", group: string, date: string, cost: number, median: number, ratio: number }
 *   | { type: "errors", group: string, errors: number, requests: number, errorRate: number, cost: number }} Waste
 */

/**
 * @typedef {object} Analysis
 * @property {{ file: string, rows: number, columns: Record<string, string> }[]} files
 * @property {number} rows
 * @property {number} skipped
 * @property {{ file: string, lines: number[] }[]} longRows
 * @property {TotalRow[]} totalRows
 * @property {number} invalidDates
 * @property {string[]} converted
 * @property {string | null} costUnit
 * @property {string | null} currency
 * @property {{ rows: number, stated: string } | null} unstatedCurrency
 * @property {{ from: string, to: string, days: number } | null} period
 * @property {Totals} total
 * @property {string[]} incomplete
 * @property {Record<string, BreakdownEntry[]>} breakdowns
 * @property {Waste[]} waste
 * @property {{ check: string, needs: string }[]} notChecked
 * @property {{ field: string, files: string[], effect: string }[]} missing
 */

/** @typedef {{ code: number, stdout: string, stderr: string }} RunResult */

const REPORTED_FIELDS = ["cost", "model", "team", "use_case", "date", "input_tokens", "output_tokens", "cache_read", "cache_creation", "requests", "errors"];
/** @type {Record<string, string>} */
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
/** @type {Record<string, string>} */
const FIELD_OF = { team: "team", model: "model", use_case: "use_case", day: "date" };

export class UsageError extends Error {}
export class DataError extends Error {}

/** @param {string} h */
const normalise = (h) => h.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
/** @param {number} n */
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
/** @param {number} n */
const round1 = (n) => Math.round((n + Number.EPSILON) * 10) / 10;
/** @param {number} n */
const money = (n) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** @param {number} n */
const int = (n) => n.toLocaleString("en-US");

/** Key and email shapes that must never be printed, wherever they appear in a value. */
const SECRET = /[\w.%+-]+@[\w.-]+\.[A-Za-z]{2,}|(?<![A-Za-z0-9])(?:(?:sk|rk|pk)[-_]|gsk_|xai-|gh[pousr]_|xox[abprs]-)[\w-]{8,}|AIza[\w-]{20,}|(?:AKIA|ASIA)[0-9A-Z]{16}|eyJ[\w-]+\.[\w-]+\.[\w-]+|(?=[A-Za-z]*\d)(?=\d*[A-Za-z])[A-Za-z0-9]{24,}/g;
/** Columns that hold the key itself, so every value is masked whatever its shape. */
const RAW_KEY_COLUMN = /^(api_?)?(key|secret|token)(_(value|hash))?$/;
/** Columns that identify a person: values are numbered, so no part of a name is shown. */
const PERSON_COLUMN = /^(user(_(id|name|email))?|e_?mail(_address)?)$/;

/** @param {string} s */
const hide = (s) => (s.includes("@") ? `${s[0]}…${s.slice(s.indexOf("@"))}` : s.length > 12 ? `${s.slice(0, 4)}…${s.slice(-4)}` : `…${s.slice(-2)}`);
/** @param {unknown} text */
export const scrub = (text) => String(text).replace(SECRET, hide);

/** Masks labels, numbering the ones that would otherwise merge two different raw values. */
function labeller() {
  /** @type {Map<string, string>} */
  const byRaw = new Map();
  /** @type {Set<string>} */
  const taken = new Set();
  let people = 0;
  /**
   * @param {string} raw
   * @param {boolean} wholeValue
   * @param {boolean} person
   * @returns {string}
   */
  return (raw, wholeValue, person) => {
    const id = `${wholeValue}:${person}:${raw}`;
    if (byRaw.has(id)) return /** @type {string} */ (byRaw.get(id));
    if (person) {
      byRaw.set(id, `user #${++people}`);
      return /** @type {string} */ (byRaw.get(id));
    }
    const masked = wholeValue ? hide(raw) : scrub(raw);
    let label = masked;
    if (masked !== raw) for (let n = 2; taken.has(label); n++) label = `${masked} #${n}`;
    taken.add(label);
    byRaw.set(id, label);
    return label;
  };
}

/**
 * RFC 4180 CSV parser: quoted fields, "" escapes, commas and newlines in quotes, CRLF, BOM.
 * @param {string} text
 * @param {number[]} [lines] receives the source line each returned row starts on
 * @returns {string[][]}
 */
export function parseCsv(text, lines = []) {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  /** @type {string[][]} */
  const rows = [];
  /** @type {string[]} */
  let row = [];
  let field = "";
  let quoted = false;
  let line = 1;
  let rowLine = 1;
  const endRow = () => {
    row.push(field);
    field = "";
    if (row.length > 1 || row[0] !== "") { rows.push(row); lines.push(rowLine); }
    row = [];
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "\n" || (c === "\r" && src[i + 1] !== "\n")) line++;
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { endRow(); rowLine = line; }
    else if (c === "\r") {
      endRow();
      if (src[i + 1] === "\n") { i++; line++; }
      rowLine = line;
    }
    else field += c;
  }
  if (quoted) throw new DataError("unterminated quote in CSV");
  endRow();
  return rows;
}

/**
 * Map headers to canonical fields. `overrides` is { field: "Exact Header" }.
 * @param {string[]} headers
 * @param {Record<string, string>} [overrides]
 * @returns {{ mapping: Mapping, missing: string[] }}
 */
export function mapColumns(headers, overrides = {}) {
  /** @type {Map<string, string>} */
  const byNorm = new Map();
  for (const h of headers) if (!byNorm.has(normalise(h))) byNorm.set(normalise(h), h);
  /** @type {Mapping} */
  const mapping = {};
  /** @type {Set<string>} */
  const used = new Set();
  for (const [field, header] of Object.entries(overrides)) {
    if (!headers.includes(header)) throw new UsageError(`--map ${field}=${header}: no column named "${header}" (columns: ${headers.map(scrub).join(", ")})`);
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

/**
 * Read one CSV file into { file, mapping, missing, records }.
 * @param {string} path
 * @param {Record<string, string>} [overrides]
 * @returns {UsageFile}
 */
export function loadFile(path, overrides = {}) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (err) {
    const e = /** @type {NodeJS.ErrnoException} */ (err);
    if (e.code === "ENOENT") throw new DataError(`file not found: ${path}`);
    if (e.code === "EISDIR") throw new DataError(`not a file: ${path}`);
    throw new DataError(`cannot read ${path}: ${e.code ?? e.message}`);
  }
  let rows;
  /** @type {number[]} */
  const lines = [];
  try {
    rows = parseCsv(text, lines);
  } catch (e) {
    throw new DataError(`${basename(path)}: ${/** @type {Error} */ (e).message}`);
  }
  if (rows.length === 0) throw new DataError(`${basename(path)}: file is empty`);
  const [headers, ...body] = rows;
  // A row with cells past the last header has shifted columns (an unquoted 1,234.50 reads as 1), so it is left out.
  /** @type {CsvRecord[]} */
  const records = [];
  /** @type {number[]} */
  const kept = [];
  /** @type {number[]} */
  const longRows = [];
  for (const [i, cells] of body.entries()) {
    if (cells.slice(headers.length).some((c) => c.trim() !== "")) { longRows.push(lines[i + 1]); continue; }
    // Reversed so that with a repeated header the first column wins, matching mapColumns.
    records.push(Object.fromEntries(headers.map((h, j) => [h, cells[j] ?? ""]).reverse()));
    kept.push(lines[i + 1]);
  }
  return { file: basename(path), ...mapColumns(headers, overrides), records, lines: kept, longRows };
}

/** @param {unknown} raw */
const stripSymbols = (raw) => String(raw ?? "").trim().replace(/^\((.*)\)$/, "-$1").replace(/[$€£¥\s]|USD|EUR|GBP/gi, "");
/**
 * The currency a cost cell is written in (`$` counts as USD), or null when it shows none.
 * @param {unknown} raw
 */
const cellCurrency = (raw) => {
  const found = String(raw ?? "").match(/[$€£¥]|USD|EUR|GBP/i)?.[0].toUpperCase();
  return found ? (/** @type {Record<string, string | undefined>} */ ({ $: "USD", "€": "EUR", "£": "GBP", "¥": "JPY" })[found] ?? found) : null;
};
/**
 * `$` and `¥` are shared by several currencies, so they agree with any of these.
 * @type {Record<string, RegExp | undefined>}
 */
const SHARES_SYMBOL = { USD: /^(USD|AUD|CAD|NZD|SGD|HKD|MXN)$/, JPY: /^(JPY|CNY)$/ };
/**
 * @param {string} symbol
 * @param {string} stated
 */
const agrees = (symbol, stated) => symbol === stated || Boolean(SHARES_SYMBOL[symbol]?.test(stated));
const THOUSANDS = /^[-+]?[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/;

/**
 * True for numbers written with a decimal comma or dot grouping, such as 0,25 or 1.234,56.
 * @param {unknown} raw
 */
const isEuropeanNumber = (raw) => {
  const s = stripSymbols(raw);
  return /^-?[-+]?[\d.,]*\d[\d.,]*$/.test(s) && ((s.includes(",") && !THOUSANDS.test(s)) || s.split(".").length > 2);
};

/**
 * Parse a money or count cell. Returns null when it isn't a number.
 * @param {unknown} raw
 * @returns {number | null}
 */
export function parseNumber(raw) {
  let s = stripSymbols(raw);
  if (THOUSANDS.test(s)) s = s.replaceAll(",", "");
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  return Number(s);
}

const SLASH_DATE = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})(?!\d)/;

/**
 * Which of day or month a slash date's parts prove comes first, or null when they prove neither.
 * @param {number} first
 * @param {number} second
 */
const provenOrder = (first, second) => (first > 12 && second <= 12 ? "dmy" : second > 12 && first <= 12 ? "mdy" : null);

/**
 * Decide dmy or mdy from a whole date column. Never guesses: throws when the column can't say.
 * @param {unknown[]} values
 * @param {string | undefined} forced
 * @param {string} where
 * @returns {string | undefined}
 */
function dateOrder(values, forced, where) {
  /** @type {Set<string>} */
  const proven = new Set();
  /** @type {string | null} */
  let ambiguous = null;
  for (const v of values) {
    const m = String(v ?? "").trim().match(SLASH_DATE);
    if (!m) continue;
    const [first, second] = [Number(m[1]), Number(m[3])];
    const order = provenOrder(first, second);
    if (order) proven.add(order);
    else if (first !== second && first <= 12) ambiguous = m[0];
  }
  if (proven.size > 1) throw new DataError(`${where}: dates are in both day/month and month/day order; fix the export`);
  const [found] = proven;
  if (forced && found && forced !== found) throw new DataError(`${where}: --date-order ${forced} contradicts the dates, which are ${found}`);
  if (!forced && !found && ambiguous) throw new DataError(`${where}: ambiguous date order (e.g. ${ambiguous}); pass --date-order dmy or --date-order mdy`);
  return forced ?? found;
}

/**
 * Normalise a date or timestamp cell to YYYY-MM-DD, or null. `order` (dmy|mdy) reads slash dates.
 * @param {unknown} raw
 * @param {string} [order]
 * @returns {string | null}
 */
export function parseDate(raw, order) {
  const s = String(raw ?? "").trim();
  const iso = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  if (/^\d{10}(\d{3})?$/.test(s)) return new Date(Number(s) * (s.length === 10 ? 1000 : 1)).toISOString().slice(0, 10);
  const m = s.match(SLASH_DATE);
  if (m) {
    const [first, second] = [Number(m[1]), Number(m[3])];
    const o = provenOrder(first, second) ?? (first === second ? "mdy" : order);
    if (!o) return null;
    const [day, month] = o === "dmy" ? [first, second] : [second, first];
    const d = new Date(Date.UTC(Number(m[4].length === 2 ? `20${m[4]}` : m[4]), month - 1, day));
    return d.getUTCMonth() === month - 1 && d.getUTCDate() === day ? d.toISOString().slice(0, 10) : null;
  }
  const d = new Date(s);
  if (!s || Number.isNaN(d.getTime())) return null;
  // A time with a stated zone is an instant: read it in UTC, not in this machine's zone.
  if (/\d:\d{2}.*(Z|GMT|UTC|[+-]\d{2}:?\d{2})/i.test(s)) return d.toISOString().slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** @param {number[]} xs */
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * @param {Row[]} rows
 * @param {(r: Row) => string} keyOf
 * @param {number} total
 * @param {boolean} [sortByKey]
 * @returns {BreakdownEntry[]}
 */
function breakdown(rows, keyOf, total, sortByKey = false) {
  /** @type {Map<string, number>} */
  const acc = new Map();
  for (const r of rows) acc.set(keyOf(r), (acc.get(keyOf(r)) ?? 0) + r.cost);
  const out = [...acc].map(([key, cost]) => ({ key, cost: round2(cost), share: total ? round1((cost / total) * 100) : 0 }));
  return out.sort(sortByKey ? (a, b) => a.key.localeCompare(b.key) : (a, b) => b.cost - a.cost || a.key.localeCompare(b.key));
}

/**
 * @param {Row[]} rows
 * @param {(r: Row) => string} keyOf
 */
function sumBy(rows, keyOf) {
  /** @type {Map<string, Sums>} */
  const acc = new Map();
  for (const r of rows) {
    const k = keyOf(r);
    /** @type {Sums} */
    const a = acc.get(k) ?? { cost: 0, input: 0, output: 0, cacheRead: 0, requests: 0, errors: 0, gaps: new Set() };
    for (const f of /** @type {const} */ (["input", "output", "cacheRead", "requests", "errors"])) if (r[f] === null) a.gaps.add(f);
    a.cost += r.cost; a.input += r.input ?? 0; a.output += r.output ?? 0; a.cacheRead += r.cacheRead ?? 0;
    a.requests += r.requests ?? 0; a.errors += r.errors ?? 0;
    acc.set(k, a);
  }
  return acc;
}

/**
 * The legacy cost_report export: an `amount` column next to `cost_type`.
 * @param {UsageFile} f
 */
const isAnthropicCostReport = (f) => {
  const headers = Object.keys(f.records[0] ?? {}).map((h) => h.toLowerCase());
  return f.mapping.cost?.toLowerCase() === "amount" && headers.includes("cost_type");
};

/**
 * The trailing row of an export when it is labelled "Total": its line, and whether it stays counted.
 * It is left out only when its amount equals the sum of the rows above.
 * @param {UsageFile} f
 * @returns {TotalRow | null}
 */
function trailingTotal(f) {
  // Read only past the length check below, so it is a row whenever it is used.
  const last = /** @type {CsvRecord} */ (f.records.at(-1));
  if (f.records.length < 2 || !Object.values(last).some((v) => /^\s*total:?\s*$/i.test(v))) return null;
  const amount = parseNumber(last[f.mapping.cost]);
  if (amount === null) return null;
  const above = f.records.slice(0, -1).reduce((s, r) => s + (parseNumber(r[f.mapping.cost]) ?? 0), 0);
  return { file: f.file, line: f.lines?.at(-1) ?? f.records.length + 1, counted: Math.abs(above - amount) >= 0.005 };
}

const NUMERIC_FIELDS = ["cost", "input_tokens", "output_tokens", "cache_read", "cache_creation", "requests", "errors"];

/**
 * Analyse loaded files. Pure: same input, same output.
 * opts.group: dimensions to combine, e.g. ["team", "model"]. opts.topTier: RegExp.
 * opts.costUnit: "cents" or "dollars" for every file, overriding detection. opts.dateOrder: "dmy" or "mdy".
 * @param {UsageFile[]} files
 * @param {AnalyzeOptions} [opts]
 * @returns {Analysis}
 */
export function analyze(files, opts = {}) {
  const topTier = opts.topTier ?? TOP_TIER;
  /** @param {string} field */
  const has = (field) => files.every((f) => f.mapping[field]);
  /** @param {string} field */
  const hasAny = (field) => files.some((f) => f.mapping[field]);
  for (const f of files) if (!f.mapping.cost) throw new DataError(`${f.file}: no cost column found (looked for ${ALIASES.cost.slice(0, 6).join(", ")}, ...). Pass --map cost="<column>"`);

  /** @type {Row[]} */
  const rows = [];
  let skipped = 0;
  let invalidDates = 0;
  /** @type {TotalRow[]} */
  const totalRows = [];
  /** @type {Set<string>} */
  const currencies = new Set();
  /** @type {Set<string>} */
  const symbols = new Set();
  /** @type {string[]} */
  const converted = [];
  let unstated = 0;
  const label = labeller();
  for (const f of files) {
    const m = f.mapping;
    const usdHeader = /usd/i.test(m.cost);
    // Anthropic's cost report gives `amount` in the currency's lowest unit (cents).
    const inCents = opts.costUnit ? opts.costUnit === "cents" : isAnthropicCostReport(f);
    if (inCents) converted.push(f.file);
    const summary = trailingTotal(f);
    if (summary) totalRows.push(summary);
    const records = summary && !summary.counted ? f.records.slice(0, -1) : f.records;
    const order = m.date ? dateOrder(records.map((r) => r[m.date]), opts.dateOrder, `${f.file} (column "${scrub(m.date)}")`) : undefined;
    const teamHeader = m.team ? normalise(m.team) : "";
    const maskTeam = RAW_KEY_COLUMN.test(teamHeader);
    const personTeam = PERSON_COLUMN.test(teamHeader);
    for (const [i, rec] of records.entries()) {
      for (const field of NUMERIC_FIELDS) {
        if (m[field] && isEuropeanNumber(rec[m[field]])) {
          throw new DataError(`${f.file} row ${f.lines?.[i] ?? i + 2}, column "${scrub(m[field])}": "${String(rec[m[field]]).trim()}" looks like a decimal comma or European number; re-export with "." as the decimal separator`);
        }
      }
      const raw = parseNumber(rec[m.cost]);
      if (raw === null) { skipped++; continue; }
      const cost = inCents ? raw / 100 : raw;
      const symbol = cellCurrency(rec[m.cost]);
      if (symbol) symbols.add(symbol);
      // Blank or unreadable cells stay null: unknown is not zero.
      /** @param {string} field */
      const num = (field) => (m[field] ? parseNumber(rec[m[field]]) : undefined);
      /**
       * @param {string} field
       * @param {boolean} [wholeValue]
       * @param {boolean} [person]
       */
      const text = (field, wholeValue = false, person = false) => {
        if (!m[field]) return null;
        const value = String(rec[m[field]]).trim();
        return value ? label(value, wholeValue, person) : "(blank)";
      };
      let date = null;
      if (m.date) { date = parseDate(rec[m.date], order); if (!date) invalidDates++; }
      // A column named in USD wins over a billing currency column, which describes a different amount.
      const stated = usdHeader ? "USD" : scrub(String(rec[m.currency] ?? "").trim()).toUpperCase();
      if (stated) currencies.add(stated);
      else unstated++;
      rows.push({ cost, model: text("model"), team: text("team", maskTeam, personTeam), use_case: text("use_case"), date,
        input: num("input_tokens"), output: num("output_tokens"), cacheRead: num("cache_read"), cacheWrite: num("cache_creation"),
        requests: num("requests"), errors: num("errors") });
    }
  }
  if (symbols.size > 1) throw new DataError(`mixed currencies in the cost cells (${[...symbols].join(", ")}); split the files by currency and run once per currency`);
  if (currencies.size > 1) throw new DataError(`mixed currencies (${[...currencies].join(", ")}); split the files by currency and run once per currency`);

  const clash = [...symbols].find((s) => [...currencies].some((c) => !agrees(s, cellCurrency(c) ?? c)));
  if (clash) throw new DataError(`mixed currencies: cost cells are written in ${clash} but the currency is stated as ${[...currencies].join(", ")}; split the files by currency or fix the export`);

  const totalRaw = rows.reduce((s, r) => s + r.cost, 0);
  /** @type {Totals} */
  const total = { cost: round2(totalRaw) };
  /** @type {string[]} */
  const incomplete = [];
  for (const [k, field] of /** @type {const} */ ([["input", "input_tokens"], ["output", "output_tokens"], ["cacheRead", "cache_read"], ["cacheWrite", "cache_creation"], ["requests", "requests"], ["errors", "errors"]])) {
    if (!hasAny(field)) continue;
    // A sum over blank cells, or over files without the column, would understate, so it isn't stated at all.
    if (rows.some((r) => r[k] === null || r[k] === undefined)) incomplete.push(field);
    else total[k] = rows.reduce((s, r) => s + (r[k] ?? 0), 0);
  }

  const dated = /** @type {(Row & { date: string })[]} */ (rows.filter((r) => r.date));
  const days = [...new Set(dated.map((r) => r.date))].sort();
  // A label is read only for a column every file has (`has`, `need`), where it is never null.
  /** @type {Record<string, (r: Row) => string>} */
  const keyFns = { team: (r) => /** @type {string} */ (r.team), model: (r) => /** @type {string} */ (r.model), use_case: (r) => /** @type {string} */ (r.use_case), day: (r) => r.date ?? "(no date)" };

  /** @type {Record<string, BreakdownEntry[]>} */
  const breakdowns = {};
  for (const dim of DIMENSIONS) if (has(FIELD_OF[dim])) breakdowns[dim] = breakdown(rows, keyFns[dim], totalRaw, dim === "day");
  const group = opts.group ?? [];
  if (group.length > 1 && group.every((d) => has(FIELD_OF[d]))) {
    breakdowns[group.join("+")] = breakdown(rows, (r) => group.map((d) => keyFns[d](r)).join(" / "), totalRaw);
  }

  // --- Waste heuristics (see references/heuristics.md) ---
  /** @type {Waste[]} */
  const waste = [];
  /** @type {Analysis["notChecked"]} */
  const notChecked = [];
  /** @type {Record<string, string>} */
  const FIELD_NAME = { input: "input_tokens", output: "output_tokens", cacheRead: "cache_read", requests: "requests", errors: "errors" };
  /**
   * Records a check skipped for one group because some of its cells are blank.
   * @param {string} check
   * @param {string} group
   * @param {Sums} a
   * @param {string[]} fields
   */
  const blank = (check, group, a, fields) => {
    const gaps = fields.filter((f) => a.gaps.has(f));
    if (gaps.length) notChecked.push({ check: `${check} (${group})`, needs: `a value in every row for ${gaps.map((f) => FIELD_NAME[f]).join(", ")}` });
    return gaps.length > 0;
  };
  /**
   * @param {string} check
   * @param {string[]} fields
   */
  const need = (check, fields) => {
    const absent = fields.filter((f) => !has(f));
    if (absent.length) notChecked.push({ check, needs: absent.join(", ") });
    return absent.length === 0;
  };

  if (need("model-tier", ["model"])) {
    const canAvg = has("requests") && has("output_tokens");
    for (const [model, a] of sumBy(rows, (r) => /** @type {string} */ (r.model))) {
      const share = totalRaw ? round1((a.cost / totalRaw) * 100) : 0;
      if (!topTier.test(model) || share < THRESHOLDS.topTierMinShare) continue;
      const avgOutputPerRequest = canAvg && a.requests && !a.gaps.has("output") && !a.gaps.has("requests") ? Math.round(a.output / a.requests) : null;
      if (avgOutputPerRequest !== null && avgOutputPerRequest > THRESHOLDS.shortOutputTokens) continue;
      waste.push({ type: "model-tier", model, cost: round2(a.cost), share, avgOutputPerRequest });
    }
  }

  if (need("no-caching", ["model", "input_tokens", "cache_read"])) {
    const perReq = has("requests");
    for (const [model, a] of sumBy(rows, (r) => /** @type {string} */ (r.model))) {
      if (a.cacheRead > 0 || (a.input < THRESHOLDS.cacheMinInputTokens && !a.gaps.has("input"))) continue;
      if (blank("no-caching", model, a, ["input", "cacheRead"])) continue;
      const avgInputPerRequest = perReq && a.requests && !a.gaps.has("requests") ? Math.round(a.input / a.requests) : null;
      if (avgInputPerRequest !== null && avgInputPerRequest < THRESHOLDS.cacheMinInputPerRequest) continue;
      waste.push({ type: "no-caching", model, cost: round2(a.cost), inputTokens: a.input, cacheRead: 0, avgInputPerRequest });
    }
  }

  if (need("runaway", ["date"]) && days.length <= THRESHOLDS.spikeMinHistoryDays) {
    notChecked.push({ check: "runaway", needs: `more than ${THRESHOLDS.spikeMinHistoryDays} days with data` });
  } else if (has("date")) {
    const byTeam = has("team");
    /** @type {Map<string, Map<string, number>>} */
    const series = new Map();
    for (const r of dated) {
      const g = byTeam ? /** @type {string} */ (r.team) : "total";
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
    for (const [group, a] of sumBy(rows, (r) => (by ? /** @type {string} */ (r[by]) : "all requests"))) {
      if (blank("errors", group, a, ["requests", "errors"]) || !a.requests) continue;
      const errorRate = round1((a.errors / a.requests) * 100);
      if (errorRate >= THRESHOLDS.errorRateMax) waste.push({ type: "errors", group, errors: a.errors, requests: a.requests, errorRate, cost: round2(a.cost) });
    }
  }

  const missing = REPORTED_FIELDS.map((field) => ({ field, files: files.filter((f) => !f.mapping[field]).map((f) => f.file), effect: EFFECT[field] }))
    .filter((m) => m.files.length)
    .map((m) => (m.files.length < files.length ? { ...m, effect: `${m.effect} (column absent from some files)` } : m));

  return {
    files: files.map((f) => ({ file: f.file, rows: f.records.length, columns: Object.fromEntries(Object.entries(f.mapping).map(([k, h]) => [k, scrub(h)])) })),
    rows: rows.length,
    skipped,
    longRows: files.filter((f) => f.longRows?.length).map((f) => ({ file: f.file, lines: /** @type {number[]} */ (f.longRows) })),
    totalRows,
    invalidDates,
    converted,
    costUnit: opts.costUnit ?? null,
    currency: currencies.size === 1 && !unstated ? [...currencies][0] : null,
    unstatedCurrency: currencies.size === 1 && unstated ? { rows: unstated, stated: [...currencies][0] } : null,
    period: days.length ? { from: days[0], to: /** @type {string} */ (days.at(-1)), days: days.length } : null,
    total,
    incomplete,
    breakdowns,
    waste,
    notChecked,
    missing,
  };
}

/** @type {Record<string, string | undefined>} */
const LABEL = { team: "team / project / key", model: "model", use_case: "use case", day: "day" };

/**
 * Render an analysis as a plain-text report. Prints only values present in `a`.
 * @param {Analysis} a
 * @returns {string}
 */
export function formatReport(a) {
  const out = [];
  const cur = a.currency ? ` ${a.currency}` : "";
  out.push("AI spend report");
  out.push(`Files: ${a.files.map((f) => `${f.file} (${int(f.rows)} rows)`).join(", ")}`);
  if (a.skipped) out.push(`Skipped rows with no numeric cost: ${int(a.skipped)}`);
  for (const { file, lines } of a.longRows) {
    const shown = lines.slice(0, 5).join(", ") + (lines.length > 5 ? ", ..." : "");
    out.push(`Warning: ${file}: ${int(lines.length)} ${lines.length === 1 ? "row" : "rows"} with more cells than headers left out (${lines.length === 1 ? "line" : "lines"} ${shown}); quote values that contain commas. Every figure excludes them.`);
  }
  for (const t of a.totalRows) {
    out.push(t.counted
      ? `Warning: the trailing Total row in ${t.file} (line ${t.line}) does not equal the sum of the rows above, so it is counted as spend. Remove it if it is a summary.`
      : `Skipped the trailing Total row in ${t.file} (line ${t.line}): it equals the sum of the rows above.`);
  }
  if (a.invalidDates) out.push(`Rows with an unreadable date: ${int(a.invalidDates)}`);
  if (a.converted.length) out.push(`Converted from cents (${a.costUnit ? "--cost-unit cents" : "Anthropic cost report"}): ${a.converted.join(", ")}`);
  if (a.costUnit === "dollars") out.push("Amounts read as written (--cost-unit dollars)");
  if (a.period) out.push(`Period: ${a.period.from} to ${a.period.to} (${int(a.period.days)} days with data)`);
  const u = a.unstatedCurrency;
  const note = u
    ? ` (currency not confirmed: ${int(u.rows)} row(s) state no currency, the rest state ${u.stated}; check they match before relying on this total)`
    : a.currency ? "" : " (currency not stated in the data)";
  out.push(`Total: ${money(a.total.cost)}${cur}${note}`);
  const usage = /** @type {const} */ ([["input", "input"], ["output", "output"], ["cacheRead", "cache read"], ["cacheWrite", "cache write"], ["requests", "requests"], ["errors", "errors"]])
    .filter(([k]) => a.total[k] !== undefined).map(([k, l]) => `${l} ${int(/** @type {number} */ (a.total[k]))}`);
  if (usage.length) out.push(`Tokens and requests: ${usage.join(" · ")}`);

  if (a.incomplete.length) out.push(`Not totalled (blank cells, or a column absent from some files): ${a.incomplete.join(", ")}`);

  for (const [dim, rows] of Object.entries(a.breakdowns)) {
    let list = rows;
    let note = "";
    if (dim === "day" && rows.length > THRESHOLDS.reportDayLimit) {
      list = [...rows].sort((x, y) => y.cost - x.cost).slice(0, THRESHOLDS.reportDayLimit);
      note = `, the ${int(THRESHOLDS.reportDayLimit)} most expensive of ${int(rows.length)}`;
    }
    const col = a.files.length === 1 && FIELD_OF[dim] ? a.files[0].columns[FIELD_OF[dim]] : null;
    out.push("", `By ${LABEL[dim] ?? dim.replace("+", " + ")}${col ? ` (column "${col}")` : ""}${note}`);
    const w = list.reduce((max, r) => Math.max(max, r.key.length), 4);
    for (const r of list) out.push(`  ${r.key.padEnd(w)}  ${money(r.cost).padStart(12)}  ${String(r.share).padStart(5)}%`);
  }

  out.push("", "Likely waste");
  if (!a.waste.length) out.push("  None found by the checks that could run.");
  for (const w of a.waste) {
    if (w.type === "model-tier") {
      const ev = w.avgOutputPerRequest !== null
        ? `averaging ${int(w.avgOutputPerRequest)} output tokens per request (short: at most ${int(THRESHOLDS.shortOutputTokens)})`
        : "output length per request not checkable (needs requests and output_tokens on every row)";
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
    out.push("", "Checks not run");
    for (const n of a.notChecked) out.push(`- ${n.check}: needs ${n.needs}`);
  }
  if (a.missing.length) {
    out.push("", "Columns not found");
    for (const m of a.missing) out.push(`- ${m.field}: ${m.effect}${a.files.length > 1 ? ` [${m.files.join(", ")}]` : ""}`);
  }
  return out.join("\n");
}

const USAGE = "usage: node analyze.mjs <file.csv>... [--json] [--group team,model] [--map field=Column]... [--top-tier <regex>] [--cost-unit cents|dollars] [--date-order dmy|mdy]";

/**
 * Parse argv; returns { files, json, group, overrides, topTier } or throws UsageError.
 * @param {string[]} argv
 * @returns {ParsedArgs}
 */
export function parseArgs(argv) {
  /** @type {ParsedArgs} */
  const opts = { files: [], json: false, group: [], overrides: {}, topTier: undefined };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      if (i + 1 >= argv.length) throw new UsageError(`${a} needs a value`);
      return argv[++i];
    };
    if (a === "--json") opts.json = true;
    else if (a === "--cost-unit" || a === "--date-order") {
      const [key, allowed] = /** @type {["costUnit" | "dateOrder", string[]]} */ (a === "--cost-unit" ? ["costUnit", ["cents", "dollars"]] : ["dateOrder", ["dmy", "mdy"]]);
      opts[key] = value();
      if (!allowed.includes(opts[key])) throw new UsageError(`${a} accepts ${allowed.join(" or ")}`);
    }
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

/**
 * CLI entry as a pure function: returns { code, stdout, stderr }.
 * @param {string[]} argv
 * @returns {RunResult}
 */
export function run(argv) {
  try {
    const o = parseArgs(argv);
    const a = analyze(o.files.map((f) => loadFile(f, o.overrides)), { group: o.group, topTier: o.topTier, costUnit: o.costUnit, dateOrder: o.dateOrder });
    return { code: 0, stdout: o.json ? JSON.stringify(a, null, 2) : formatReport(a), stderr: "" };
  } catch (e) {
    if (e instanceof UsageError) return e.message === "help" ? { code: 0, stdout: USAGE, stderr: "" } : { code: 2, stdout: "", stderr: `${scrub(e.message)}\n${USAGE}` };
    return { code: 1, stdout: "", stderr: `error: ${scrub(/** @type {{ message?: unknown } | null | undefined} */ (e)?.message ?? String(e))}` };
  }
}

/** True when this file is what Node was asked to run, including through a symlinked path. */
const isEntryPoint = () => {
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
};

if (isEntryPoint()) {
  const r = run(process.argv.slice(2));
  if (r.stdout) process.stdout.write(`${r.stdout}\n`);
  if (r.stderr) process.stderr.write(`${r.stderr}\n`);
  process.exitCode = r.code;
}
