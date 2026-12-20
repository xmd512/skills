import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import { parseCsv, mapColumns, loadFile, analyze, formatReport, run, THRESHOLDS } from "../analyze.mjs";

const fixtures = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const fx = (name) => join(fixtures, name);
const analyzeFiles = (names, opts) => analyze(names.map((n) => loadFile(fx(n))), opts);
const cents = (n) => Math.round(n * 100);
const tmpCsv = (text) => {
  const path = join(mkdtempSync(join(tmpdir(), "spend-")), "x.csv");
  writeFileSync(path, text);
  return path;
};
const inline = (text) => loadFile(tmpCsv(text));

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
  const a = analyze([inline("date,amount,currency\n2026-11-01,12345,USD\n")]);
  assert.equal(a.total.cost, 12345);
  assert.deepEqual(a.converted, []);
});

// --- Secrets and personal data -------------------------------------------

// Built at runtime so no key-shaped literal is committed.
const fakeKeys = [
  ["sk", "ant", "api03", "FAKE" + "a1".repeat(20) + "AAAA"].join("-"),
  ["sk", "ant", "api03", "FAKE" + "b2".repeat(20) + "AAAA"].join("-"),
  "AKIA" + "FAKE".repeat(4),
  "f4ke".repeat(16),
];
const fakeEmail = ["jane.doe", "example.com"].join("@");

test("keys and emails are masked in text and --json output, and distinct keys stay distinct", () => {
  const csv = ["api_key,feature,model,requests,errors,cost", ...[...fakeKeys, fakeEmail].map((k) => `${k},owner ${k},m,100,50,20`)].join("\n");
  const path = tmpCsv(csv);
  for (const flags of [[], ["--json"], ["--group", "team,use_case"]]) {
    const r = run([path, ...flags]);
    assert.equal(r.code, 0, r.stderr);
    for (const secret of [...fakeKeys, fakeEmail]) assert.ok(!r.stdout.includes(secret), `leaked ${secret.slice(0, 6)} with ${flags}`);
  }
  assert.equal(JSON.parse(run([path, "--json"]).stdout).breakdowns.team.length, 5);
});

test("every value of a raw api_key column is masked, even when it has no known key shape", () => {
  const a = analyze([inline("api_key,cost\nplainsecretvalue,1\n")]);
  assert.notEqual(a.breakdowns.team[0].key, "plainsecretvalue");
});

test("a headerless file does not echo key values in errors or column names", () => {
  const r = run([tmpCsv(`${fakeKeys[0]},1\n${fakeKeys[1]},2\n`)]);
  assert.equal(r.code, 1);
  const m = run([tmpCsv(`${fakeKeys[0]},1\n`), "--map", "cost=nope"]);
  assert.ok(!m.stderr.includes(fakeKeys[0]));
});

test("model names and ordinary team names are not masked", () => {
  const a = analyze([inline("team,model,cost\nbatch-etl,claude-sonnet-4-5-20250929,1\n")]);
  assert.equal(a.breakdowns.team[0].key, "batch-etl");
  assert.equal(a.breakdowns.model[0].key, "claude-sonnet-4-5-20250929");
});

// --- Ambiguous input ------------------------------------------------------

test("CLI runs when invoked through a symlinked path", () => {
  const dir = mkdtempSync(join(tmpdir(), "spend-link-"));
  const link = join(dir, "analyze.mjs");
  symlinkSync(join(fixtures, "..", "..", "analyze.mjs"), link);
  const r = spawnSync(process.execPath, [link, fx("spike.csv")], { encoding: "utf8" });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /AI spend report/);
});

test("an Azure export with costInUsd and costInBillingCurrency reports the billing amount in the billing currency", () => {
  const a = analyze([inline("date,costInUsd,costInBillingCurrency,BillingCurrency\n2026-11-01,110,100,EUR\n")]);
  assert.equal(a.total.cost, 100);
  assert.equal(a.currency, "EUR");
});

test("a costInUsd column is labelled USD even when a billing currency column says otherwise", () => {
  const a = analyze([inline("date,costInUsd,BillingCurrency\n2026-11-01,110,EUR\n")]);
  assert.equal(a.total.cost, 110);
  assert.equal(a.currency, "USD");
});

test("decimal commas stop with a clear message instead of being inflated or skipped", () => {
  for (const bad of ["0,25", "1,5", "1.234,56", "0,250"]) {
    assert.throws(() => analyze([inline(`model,cost\nm,"${bad}"\n`)]), (e) => /decimal comma/i.test(e.message) && e.message.includes(bad) && /row 2/.test(e.message), bad);
  }
  assert.throws(() => analyze([inline('model,cost,input_tokens\nm,1,"1,5"\n')]), /decimal comma/i);
  assert.equal(analyze([inline('model,cost\nm,"1,234,567.5"\n')]).total.cost, 1234567.5);
});

test("rows with no stated currency are not labelled with another file's currency", () => {
  const a = analyze([inline("model,cost,currency\nm,1,EUR\n"), inline("model,cost\nm,2\n")]);
  assert.equal(a.currency, null);
  assert.deepEqual(a.unstatedCurrency, { rows: 1, stated: "EUR" });
  const report = formatReport(a);
  assert.match(report, /1 row.*state.*no currency/i);
  assert.doesNotMatch(report, /3\.00 EUR/);
});

const dates = (...cells) => inline(["date,cost", ...cells.map((c) => `${c},1`)].join("\n"));

test("slash, dash and dot dates take the order the column proves", () => {
  for (const sep of ["/", "-", "."]) {
    const dmy = analyze([dates(["01", "11", "2026"].join(sep), ["13", "11", "2026"].join(sep))]);
    assert.deepEqual([dmy.period.from, dmy.period.to], ["2026-11-01", "2026-11-13"]);
    const mdy = analyze([dates(["11", "01", "2026"].join(sep), ["11", "13", "2026"].join(sep))]);
    assert.deepEqual([mdy.period.from, mdy.period.to], ["2026-11-01", "2026-11-13"]);
  }
});

test("ambiguous or contradictory date order stops, and --date-order resolves ambiguity", () => {
  assert.throws(() => analyze([dates("01/11/2026", "02/11/2026")]), /--date-order/);
  assert.throws(() => analyze([dates("13/11/2026", "11/13/2026")]), /date/i);
  assert.equal(analyze([dates("01/11/2026")], { dateOrder: "dmy" }).period.from, "2026-11-01");
  assert.equal(analyze([dates("01/11/2026")], { dateOrder: "mdy" }).period.from, "2026-01-11");
  assert.equal(analyze([dates("05/05/2026")]).period.from, "2026-05-05");
  assert.equal(run([fx("spike.csv"), "--date-order", "ymd"]).code, 2);
});

test("--cost-unit overrides cents detection in both directions and the report says why", () => {
  const plain = tmpCsv("date,amount,currency\n2026-11-01,12345,USD\n");
  const cents_ = run([plain, "--cost-unit", "cents"]);
  assert.match(cents_.stdout, /Total: 123\.45 USD/);
  assert.match(cents_.stdout, /Converted from cents \(--cost-unit cents\)/);
  const dollars = run([fx("anthropic-cost-report.csv"), "--cost-unit", "dollars", "--json"]);
  assert.equal(JSON.parse(dollars.stdout).total.cost, 13000.5);
  assert.equal(run([plain, "--cost-unit", "pence"]).code, 2);
});

test("a bare total column is not taken as spend", () => {
  const f = inline("date,model,total_tokens,total\n2026-11-01,m,100,100\n");
  assert.throws(() => analyze([f]), /no cost column.*--map/s);
});

// --- Gaps in the data ------------------------------------------------------

test("blank numeric cells are unknown, not zero", () => {
  const cache = analyze([inline("model,requests,input_tokens,cache_read_tokens,cost\nm,100,2000000,,5\n")]);
  assert.ok(!cache.waste.some((w) => w.type === "no-caching"));
  assert.ok(cache.notChecked.some((n) => n.check === "no-caching (m)" && /cache_read/.test(n.needs)));
  assert.equal(cache.total.cacheRead, undefined);
  assert.deepEqual(cache.incomplete, ["cache_read"]);
  assert.match(formatReport(cache), /Not totalled.*cache_read/);
  const perRequest = analyze([inline("model,requests,input_tokens,cache_read_tokens,cost\nm,,2000000,0,5\n")]);
  assert.equal(perRequest.waste.find((w) => w.type === "no-caching").avgInputPerRequest, null);
  const tier = analyze([inline("model,requests,output_tokens,cost\nclaude-opus-4,100,,5\n")]);
  assert.equal(tier.waste.find((w) => w.type === "model-tier").avgOutputPerRequest, null);
  const errors = analyze([inline("team,requests,errors,cost\na,100,30,5\na,,30,5\n")]);
  assert.ok(!errors.waste.some((w) => w.type === "errors"));
  assert.ok(errors.notChecked.some((n) => n.check === "errors (a)" && /requests/.test(n.needs)));
});

test("cost cells in different currency symbols stop the run", () => {
  assert.throws(() => analyze([inline("model,cost\nm,$12\nm,€5\n")]), /currenc/i);
  assert.equal(analyze([inline("model,cost\nm,$12\nm,USD 5\n")]).total.cost, 17);
});

test("too few days of history is reported as a runaway check that did not run", () => {
  const a = analyze([inline("date,cost\n2026-01-01,1\n2026-01-02,100\n")]);
  assert.ok(a.notChecked.some((n) => n.check === "runaway" && n.needs.includes(`more than ${THRESHOLDS.spikeMinHistoryDays} days`)));
});

test("values in a user column are masked, since they name people", () => {
  for (const header of ["user", "user_id"]) {
    const a = analyze([inline(`${header},cost\njsmith,1\n`)]);
    assert.notEqual(a.breakdowns.team[0].key, "jsmith", header);
  }
});

test("a timestamp with an explicit zone lands on the same day on every machine", () => {
  const module = join(fixtures, "..", "..", "analyze.mjs");
  const script = `const { parseDate } = await import(${JSON.stringify(module)}); console.log(parseDate("Sun, 01 Nov 2026 23:30:00 GMT"), parseDate("01-Nov-2026"));`;
  for (const TZ of ["Pacific/Auckland", "America/Los_Angeles"]) {
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", env: { ...process.env, TZ } });
    assert.equal(r.stdout.trim(), "2026-11-01 2026-11-01", `${TZ} ${r.stderr}`);
  }
});

test("a repeated header reads the first column, the one that was mapped", () => {
  assert.equal(analyze([inline("model,cost,model\nx,1,y\n")]).breakdowns.model[0].key, "x");
});

test("a very large number of distinct keys still renders", () => {
  const a = analyze([inline("team,cost\nt,1\n")]);
  a.breakdowns.team = Array.from({ length: 200_000 }, (_, i) => ({ key: `t${i}`, cost: 1, share: 0 }));
  assert.doesNotThrow(() => formatReport(a));
});

test("errors name the line in the file, counting blank and multi-line rows", () => {
  assert.throws(() => analyze([inline('model,cost\n"a\nb",1\n\nm,"1,5"\n')]), /row 5/);
});

test("rows with more cells than headers are left out with a warning, and the run continues", () => {
  const a = analyze([inline("model,cost\nm,1,234.50\nm,2\nm,3,\n")]);
  assert.equal(a.total.cost, 5);
  assert.deepEqual(a.longRows, [{ file: "x.csv", lines: [2] }]);
  assert.match(formatReport(a), /Warning: x\.csv: 1 row with more cells than headers left out \(line 2\)/);
});

test("a trailing Total row that equals the sum of the rows above is skipped and reported", () => {
  const a = analyze([inline("date,model,requests,cost\n2026-11-01,m,1,0.1\n2026-11-02,m,1,0.2\nTotal,,,$0.30\n")]);
  assert.equal(a.total.cost, 0.3);
  assert.equal(a.total.requests, 2);
  assert.equal(a.rows, 2);
  assert.equal(a.invalidDates, 0);
  assert.equal(a.skipped, 0);
  assert.deepEqual(a.totalRows, [{ file: "x.csv", line: 4, counted: false }]);
  assert.match(formatReport(a), /Skipped the trailing Total row in x\.csv \(line 4\)/);
});

test("a trailing Total row that does not equal the sum stays counted, with a note", () => {
  const a = analyze([inline("team,cost\na,5\nTotal,7\n")]);
  assert.equal(a.total.cost, 12);
  assert.deepEqual(a.totalRows, [{ file: "x.csv", line: 3, counted: true }]);
  assert.match(formatReport(a), /trailing Total row in x\.csv \(line 3\) does not equal the sum.*counted/);
});

test("only a trailing row labelled Total is treated as a summary", () => {
  assert.equal(analyze([inline("team,cost\na,5\nTotal,5\nb,1\n")]).total.cost, 11);
  assert.equal(analyze([inline("team,cost\na,5\nb,5\n")]).total.cost, 10);
  assert.equal(analyze([inline("team,cost\nTotal,0\n")]).rows, 1);
});

test("a Total row is compared with its own file in the export's unit", () => {
  const report = inline("amount,cost_type\n100,tokens\n200,tokens\n300,Total\n");
  const a = analyze([report, inline("model,cost\nm,1\n")]);
  assert.equal(a.total.cost, 4);
});

test("the skill asks before writing pasted CSV to a temporary file", () => {
  const skill = readFileSync(join(fixtures, "..", "..", "..", "SKILL.md"), "utf8");
  const step = skill.split("\n").find((line) => line.startsWith("- If the CSV is pasted"));
  assert.match(step, /ask the user to confirm before writing/i);
});

test("a column absent from some files is not totalled", () => {
  const a = analyze([inline("model,requests,cost\nm,100,1\n"), inline("model,cost\nm,1\n")]);
  assert.equal(a.total.requests, undefined);
  assert.deepEqual(a.incomplete, ["requests"]);
});

test("a currency symbol that contradicts the stated currency stops the run", () => {
  assert.throws(() => analyze([inline("model,cost,currency\nm,$12,EUR\n")]), /mixed currencies/);
  assert.throws(() => analyze([inline("model,cost_usd\nm,€12\n")]), /mixed currencies/);
  assert.equal(analyze([inline("model,cost,currency\nm,$12,CAD\n")]).currency, "CAD");
  assert.equal(analyze([inline("model,cost,currency\nm,€12,EUR\n")]).total.cost, 12);
  assert.equal(analyze([inline("model,cost,currency\nm,$12,$\n")]).total.cost, 12);
  assert.equal(analyze([inline("model,cost,currency\nm,€12,€\n")]).total.cost, 12);
});

test("no part of a user's name is shown, and people stay distinct", () => {
  const a = analyze([inline("user,cost\nmichaeljordan,2\njane@acme.com,1\n")]);
  assert.deepEqual(a.breakdowns.team.map((r) => r.key), ["user #1", "user #2"]);
  assert.doesNotMatch(JSON.stringify(a) + formatReport(a), /mich|rdan|jane|acme/);
});
