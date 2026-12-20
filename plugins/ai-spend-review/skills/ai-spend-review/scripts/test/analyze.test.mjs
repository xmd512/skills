import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import { parseCsv, mapColumns, loadFile, analyze, formatReport, run, THRESHOLDS } from "../analyze.mjs";

const fixtures = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const fx = (name) => join(fixtures, name);
const analyzeFiles = (names, opts) => analyze(names.map((n) => loadFile(fx(n))), opts);
const cents = (n) => Math.round(n * 100);

// --- CSV parsing ---------------------------------------------------------

test("parses quoted fields, commas and escaped quotes inside quotes, CRLF and a BOM", () => {
  const rows = parseCsv(readFileSync(fx("quoted-bom.csv"), "utf8"));
  assert.deepEqual(rows[0], ["Date", "Workspace", "Model", "Amount (USD)"]);
  assert.deepEqual(rows[1], ["2026-11-01", "Search, Ranking", "claude-sonnet-4", "$1,234.50"]);
  assert.equal(rows[2][1], 'Ops "Core"');
  assert.equal(rows.length, 4);
});

test("parses newlines inside quoted fields and ignores blank trailing lines", () => {
  assert.deepEqual(parseCsv('a,b\n"x\ny",2\n\n'), [["a", "b"], ["x\ny", "2"]]);
});

test("rejects an unterminated quote", () => {
  assert.throws(() => parseCsv('a,b\n"x,1\n'), /unterminated quote/i);
});

// --- Column mapping ------------------------------------------------------

test("maps provider column aliases to canonical fields", () => {
  const { mapping } = mapColumns(["Date", "Workspace", "Model", "Amount (USD)", "prompt_tokens", "completion_tokens", "cache_read_input_tokens"]);
  assert.equal(mapping.date, "Date");
  assert.equal(mapping.team, "Workspace");
  assert.equal(mapping.model, "Model");
  assert.equal(mapping.cost, "Amount (USD)");
  assert.equal(mapping.input_tokens, "prompt_tokens");
  assert.equal(mapping.output_tokens, "completion_tokens");
  assert.equal(mapping.cache_read, "cache_read_input_tokens");
});

test("prefers team over project over workspace over api key for the team dimension", () => {
  assert.equal(mapColumns(["api_key_id", "project", "team", "cost"]).mapping.team, "team");
  assert.equal(mapColumns(["api_key_id", "workspace", "cost"]).mapping.team, "workspace");
  assert.equal(mapColumns(["api_key_name", "cost"]).mapping.team, "api_key_name");
});

test("lists canonical columns that were not found", () => {
  const { missing } = mapColumns(["date", "model", "cost"]);
  assert.ok(missing.includes("team"));
  assert.ok(missing.includes("cache_read"));
  assert.ok(!missing.includes("model"));
});

test("a file without a cost column is an error, not a zero total", () => {
  assert.throws(() => analyze([{ file: "x.csv", ...mapColumns(["date", "model"]), records: [] }]), /cost/i);
});

// --- Totals and breakdowns ----------------------------------------------

test("multi-team file: total, team and model breakdowns", () => {
  const a = analyzeFiles(["multi-team.csv"]);
  assert.equal(a.total.cost, 146.63);
  assert.equal(a.rows, 11);
  const team = Object.fromEntries(a.breakdowns.team.map((r) => [r.key, r.cost]));
  assert.deepEqual(team, { platform: 131.25, support: 12.75, growth: 2.63 });
  assert.equal(a.breakdowns.team[0].key, "platform", "sorted by cost, highest first");
  const model = Object.fromEntries(a.breakdowns.model.map((r) => [r.key, r.cost]));
  assert.equal(model["claude-opus-4"], 124.85);
  assert.equal(a.period.from, "2026-11-01");
  assert.equal(a.period.to, "2026-11-03");
  assert.equal(a.breakdowns.day.length, 3);
});

test("breakdowns always sum to the total (no invented money)", () => {
  for (const f of ["multi-team.csv", "no-team.csv", "quoted-bom.csv", "spike.csv"]) {
    const a = analyzeFiles([f]);
    for (const [dim, rows] of Object.entries(a.breakdowns)) {
      const sum = rows.reduce((s, r) => s + cents(r.cost), 0);
      assert.ok(Math.abs(sum - cents(a.total.cost)) <= rows.length, `${f} ${dim}: ${sum} vs ${cents(a.total.cost)}`);
    }
  }
});

test("missing team column: no team breakdown, and the gap is reported", () => {
  const a = analyzeFiles(["no-team.csv"]);
  assert.equal(a.total.cost, 8.04);
  assert.equal(a.breakdowns.team, undefined);
  assert.ok(a.missing.some((m) => m.field === "team"));
  const report = formatReport(a);
  assert.match(report, /team/i);
  assert.match(report, /not found/i);
  assert.doesNotMatch(report, /^By team/m);
});

test("quoted amounts with currency symbols and thousands separators are parsed", () => {
  const a = analyzeFiles(["quoted-bom.csv"]);
  assert.equal(a.total.cost, 2246.75);
  assert.equal(a.breakdowns.team.find((r) => r.key === "Search, Ranking").cost, 2234.5);
});

test("unparseable cost values are counted and skipped, never guessed", () => {
  const file = { file: "x.csv", ...mapColumns(["model", "cost"]), records: [{ model: "m", cost: "12.5" }, { model: "m", cost: "n/a" }, { model: "m", cost: "" }] };
  const a = analyze([file]);
  assert.equal(a.total.cost, 12.5);
  assert.equal(a.skipped, 2);
});

test("mixed currencies are an error", () => {
  const file = { file: "x.csv", ...mapColumns(["model", "cost", "currency"]), records: [{ model: "m", cost: "1", currency: "USD" }, { model: "m", cost: "1", currency: "EUR" }] };
  assert.throws(() => analyze([file]), /currenc/i);
});

test("custom --group combines dimensions", () => {
  const a = analyzeFiles(["multi-team.csv"], { group: ["team", "model"] });
  const row = a.breakdowns["team+model"].find((r) => r.key === "platform / claude-opus-4");
  assert.equal(row.cost, 124.85);
});

test("combines several files and keeps per-file missing columns", () => {
  const a = analyzeFiles(["multi-team.csv", "no-team.csv"]);
  assert.equal(a.total.cost, 154.67);
  assert.ok(a.missing.some((m) => m.field === "team" && m.files.includes("no-team.csv")));
});

// --- Waste heuristics ----------------------------------------------------

test("flags a runaway spike against the trailing median", () => {
  const a = analyzeFiles(["spike.csv"]);
  const spike = a.waste.find((w) => w.type === "runaway");
  assert.ok(spike, "spike flagged");
  assert.equal(spike.group, "batch-etl");
  assert.equal(spike.date, "2026-11-08");
  assert.equal(spike.cost, 240);
  assert.equal(spike.median, 20);
  assert.ok(!a.waste.some((w) => w.type === "runaway" && w.group === "chatbot"));
});

test("flags top-tier spend on short outputs and zero cache reads on large inputs", () => {
  const a = analyzeFiles(["multi-team.csv"]);
  const tier = a.waste.find((w) => w.type === "model-tier");
  assert.equal(tier.model, "claude-opus-4");
  assert.equal(tier.cost, 124.85);
  assert.equal(tier.avgOutputPerRequest, 150);
  const cache = a.waste.filter((w) => w.type === "no-caching").map((w) => w.model);
  assert.ok(cache.includes("claude-opus-4"));
  assert.ok(!cache.includes("claude-haiku-4"), "haiku has cache reads");
  assert.ok(!cache.includes("gpt-4o-mini"), "small inputs per request");
});

test("checks that cannot run say which column they need", () => {
  const a = analyzeFiles(["spike.csv"]);
  assert.ok(a.notChecked.some((n) => n.check === "no-caching" && /cache_read/.test(n.needs)));
});

test("flags a high error rate when error and request counts exist", () => {
  const file = { file: "x.csv", ...mapColumns(["team", "model", "requests", "errors", "cost"]), records: [{ team: "a", model: "m", requests: "100", errors: "30", cost: "5" }, { team: "b", model: "m", requests: "100", errors: "1", cost: "5" }] };
  const errs = analyze([file]).waste.filter((w) => w.type === "errors");
  assert.equal(errs.length, 1);
  assert.equal(errs[0].group, "a");
  assert.equal(errs[0].errorRate, 30);
});

// --- Report integrity -----------------------------------------------------

const numbersIn = (value, out = new Set()) => {
  if (typeof value === "number") out.add(String(value)).add(value.toFixed(2)).add(value.toLocaleString("en-US")).add(value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  else if (typeof value === "string") for (const m of value.match(/\d[\d,.]*/g) ?? []) out.add(m.replace(/[.,]$/, ""));
  else if (value && typeof value === "object") for (const v of Object.values(value)) numbersIn(v, out);
  return out;
};

test("the text report contains no number that is not in the computed analysis", () => {
  for (const f of ["multi-team.csv", "no-team.csv", "quoted-bom.csv", "spike.csv"]) {
    const a = analyzeFiles([f]);
    const allowed = numbersIn({ a, THRESHOLDS });
    const report = formatReport(a);
    for (const n of report.match(/\d[\d,.]*/g) ?? []) {
      const clean = n.replace(/[.,]$/, "");
      assert.ok(allowed.has(clean), `${f}: "${clean}" appears in the report but not in the analysis`);
    }
    assert.ok(report.includes(a.total.cost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })));
  }
});

// --- CLI ------------------------------------------------------------------

test("CLI: exit 2 with usage when no file is given", () => {
  const r = run([]);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /usage/i);
});

test("CLI: exit 2 on an unknown flag or group dimension", () => {
  assert.equal(run(["--nope", fx("spike.csv")]).code, 2);
  assert.equal(run([fx("spike.csv"), "--group", "colour"]).code, 2);
});

test("CLI: exit 1 with a clear message, not a stack trace, on a missing file", () => {
  const r = run([fx("does-not-exist.csv")]);
  assert.equal(r.code, 1);
  assert.match(r.stderr, /not found|no such file/i);
  assert.doesNotMatch(r.stderr, /at .*\.mjs:\d+/);
});

test("CLI: --json prints the analysis as JSON", () => {
  const r = run([fx("multi-team.csv"), "--json"]);
  assert.equal(r.code, 0);
  assert.equal(JSON.parse(r.stdout).total.cost, 146.63);
});

test("an Anthropic cost report's amount is in cents and is converted to dollars, and the report says so", () => {
  const a = analyzeFiles(["anthropic-cost-report.csv"]);
  assert.equal(a.total.cost, 130.01);
  assert.match(formatReport(a), /converted from cents/i);
});

test("a plain amount column without cost_type is left as written", () => {
  const rows = parseCsv("date,amount,currency\n2026-11-01,12345,USD\n");
  assert.equal(mapColumns(rows[0]).amountInCents, undefined);
});
