// The terminal output style (docs/terminal-style.md) is applied the same way
// by every styled skill: drawn templates fit the width, emoji stay out of
// aligned blocks, severity marks keep their word, and no mascot character,
// speech bubble or sign-off is printed by a skill.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (...parts) => readFileSync(join(root, ...parts), "utf8");
const dirs = (...parts) => readdirSync(join(root, ...parts), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);

// Plugins that follow the style; each of their skills must carry it.
// Add a plugin here once its skills have an Output style (docs/terminal-style.md).
const STYLED = ["compliance", "agent-a11y", "spend-review", "pr-review", "agent-loops"];
// A plugin README shows the look under one of these headings.
const EXAMPLE_HEADINGS = ["## Example run", "## Example chat output"];
const WIDTH = 72;
const SEVERITY = { "🛑": "blocker", "⚠️": "should fix", "👀": "worth a look", "❓": "could not verify", "✅": "clear" };
const ASCII_MARKS = ["x blocker", "! should fix", "o worth a look", "? could not verify"];
const EMOJI = /\p{Extended_Pictographic}/u;
const BOX = /[╭╮╰╯│─]/;
const CLEAN_RUN_BANNED = /compliant|certified|approved|cleared/i;
// The mascot characters that were removed from skill output. "Stamp" and
// "Relay" are also ordinary words, so a name only counts where it is used as
// a name: as a heading, in bold, with a possessive or a job title, doing
// something a character did, or capitalised in the middle of a sentence.
const OLD_NAMES = "Tally|Usher|Ledger|Stamp|Relay";
const CHARACTER_NAME = new RegExp([
  `^#+ (?:${OLD_NAMES})$`,
  `\\*\\*(?:${OLD_NAMES})\\*\\*`,
  `\\b(?:${OLD_NAMES})(?:'s\\b|, (?:Inspector|Front of house|Bookkeeper|Reviewer|Dispatcher)\\b|: "| (?:appears|stands|says|has no|is this plugin)\\b)`,
  `(?<=[a-z,;(] )(?:${OLD_NAMES})\\b`,
  `checked by \\w+`,
].join("|"), "m");
const FACE = /\([ -][oO^][ -][oO^][ -]\)/; // ( o o ), (-o-o-), ( ^ ^ )

const columns = (line) => [...line].length;
const section = (text, heading) => {
  const start = text.split("\n").findIndex((l) => l.trim() === heading);
  if (start === -1) return null;
  const lines = text.split("\n").slice(start + 1);
  const level = heading.match(/^#+/)[0].length;
  const end = lines.findIndex((l) => new RegExp(`^#{1,${level}} `).test(l));
  return (end === -1 ? lines : lines.slice(0, end)).join("\n");
};
// Fenced blocks as arrays of lines; `only` keeps blocks with that info string.
const fences = (text, only) => {
  const blocks = [];
  let open = null;
  for (const line of text.split("\n")) {
    const m = line.match(/^\s*```(\w*)\s*$/);
    if (m && open === null) open = { info: m[1], lines: [] };
    else if (m) { if (!only || open.info === only) blocks.push(open.lines); open = null; }
    else if (open) open.lines.push(line);
  }
  return blocks;
};
const outsideFences = (text) => {
  let open = false;
  return text.split("\n").filter((line) => { if (/^\s*```/.test(line)) { open = !open; return false; } return !open; });
};

const styleDoc = read("docs", "terminal-style.md");
const example = (plugin) => EXAMPLE_HEADINGS.map((h) => section(read("plugins", plugin, "README.md"), h)).find((text) => text && fences(text, "text").some((block) => block.some((line) => BOX.test(line)))) ?? "";
const skills = STYLED.flatMap((plugin) => dirs("plugins", plugin, "skills").map((skill) => ({ plugin, skill, dir: join("plugins", plugin, "skills", skill) })));

// Every place a drawn template can live: [label, fenced blocks, full text].
const drawn = [
  ["docs/terminal-style.md", fences(styleDoc), styleDoc],
  ...skills.map(({ dir }) => [join(dir, "references/output-style.md"), existsSync(join(root, dir, "references/output-style.md")) ? fences(read(dir, "references/output-style.md")) : [], existsSync(join(root, dir, "references/output-style.md")) ? read(dir, "references/output-style.md") : ""]),
  ...skills.map(({ dir }) => [join(dir, "SKILL.md"), fences(read(dir, "SKILL.md"), "text"), section(read(dir, "SKILL.md"), "## Output style") ?? ""]),
  ...STYLED.map((plugin) => [`plugins/${plugin}/README.md (example)`, fences(example(plugin), "text"), example(plugin)]),
];

test("the style guide defines the width, the severity set once, the ASCII marks and the plain mode", () => {
  assert.match(styleDoc, /72 columns/);
  const set = section(styleDoc, "## Severity set");
  assert.ok(set, "docs/terminal-style.md needs a '## Severity set' section");
  for (const [mark, word] of Object.entries(SEVERITY)) {
    assert.ok(set.includes(`${mark} ${word}`), `severity set is missing "${mark} ${word}"`);
    assert.equal(styleDoc.split(`| \`${mark} ${word}\``).length, 2, `"${mark} ${word}" must be defined in exactly one table row`);
  }
  for (const mark of ASCII_MARKS) assert.ok(set.includes(mark), `severity set is missing the ASCII mark "${mark}"`);
  assert.match(styleDoc, /plain/i);
  assert.match(styleDoc, /quiet/i);
});

for (const { plugin, skill, dir } of skills) {
  test(`${skill}: SKILL.md has an Output style section that links its own reference`, () => {
    const style = section(read(dir, "SKILL.md"), "## Output style");
    assert.ok(style, "SKILL.md needs a '## Output style' section");
    assert.ok(style.includes("(references/output-style.md)"), "link references/output-style.md");
    assert.ok(existsSync(join(root, dir, "references/output-style.md")), "references/output-style.md is missing");
    assert.match(style, /plain/i, "say what plain output drops");
    assert.match(style, /never (replaces|hides)/i, "say that styling never replaces a required element");
    assert.doesNotMatch(style, /https?:/, "no links in the Output style section");
  });

  test(`${skill}: the header card names the skill and the plugin, and the reference has the fallback`, () => {
    const ref = read(dir, "references/output-style.md");
    const [card] = fences(section(ref, "## Header") ?? "");
    assert.ok(card, "the Header section needs the card in a fenced block");
    assert.match(card[0], /^╭─+╮$/, "the card opens the block: nothing is drawn above or beside it");
    assert.ok(card[1].includes(skill), "the first row names the skill");
    assert.match(card[1], new RegExp(` ${plugin} │$`), "the top-right cell holds the plugin name");
    assert.match(card.at(-1), /^╰─+╯$/, "the card closes the block: nothing is drawn under it");
    assert.match(ref, /## Plain output and ASCII fallback/);
  });

  test(`${skill}: one progress line per step, with a bar that matches the counter`, () => {
    const ref = read(dir, "references/output-style.md");
    const lines = fences(section(ref, "## Progress") ?? "").flat().map((l) => l.match(/^\[(■*)(□*)\] (\d+)\/(\d+)  \S/)).filter(Boolean);
    assert.ok(lines.length >= 3, "the Progress section needs its lines in a fenced block");
    lines.forEach(([, done, left, n, total], i) => {
      assert.equal(Number(n), i + 1, "steps are numbered in order");
      assert.equal(Number(total), lines.length, "the total equals the number of lines");
      assert.equal(done.length, i + 1, "filled cells equal the step number");
      assert.equal(done.length + left.length, lines.length, "the bar is as wide as the number of steps");
    });
  });

  test(`${skill}: the share card is at most 10 lines, with no URL`, () => {
    const [card] = fences(section(read(dir, "references/output-style.md"), "## Share card") ?? "");
    assert.ok(card, "the Share card section needs a fenced template");
    assert.ok(card.length <= 10, "at most 10 lines");
    assert.doesNotMatch(card.join("\n"), /https?:|www\.|xavier/i);
    assert.match(card[0], /^╭─+╮$/);
    assert.match(card.at(-1), /^╰─+╯$/, "the card closes the block: no line under it");
  });
}

test(`every drawn line fits ${WIDTH} columns`, () => {
  for (const [label, blocks] of drawn) for (const line of blocks.flat()) assert.ok(columns(line) <= WIDTH, `${label}: ${columns(line)} columns: ${line}`);
});

test("no emoji inside a fenced block", () => {
  for (const [label, blocks] of drawn) for (const line of blocks.flat()) assert.doesNotMatch(line, EMOJI, `${label}: ${line}`);
});

test("no mascot character, speech bubble or sign-off in any styled file", () => {
  const files = [
    ["docs/terminal-style.md", styleDoc],
    ["README.md", read("README.md")],
    ...STYLED.map((plugin) => [`plugins/${plugin}/README.md`, read("plugins", plugin, "README.md")]),
    ...skills.flatMap(({ dir }) => ["SKILL.md", "references/output-style.md"].map((file) => [join(dir, file), read(dir, file)])),
  ];
  for (const [label, text] of files) {
    const name = text.match(CHARACTER_NAME);
    assert.equal(name, null, `${label}: a character is named: "${name?.[0]}"`);
    assert.doesNotMatch(text, /^## (Meet the crew|The crew|Bubble lines|Stamp)$/m, `${label}: a character section`);
    assert.doesNotMatch(text, /speech bubble|sign-off line|rare line/i, `${label}: character vocabulary`);
    for (const line of fences(text).flat()) {
      assert.doesNotMatch(line, FACE, `${label}: a drawn face: ${line}`);
      // A box that starts after other text on the line is a bubble beside a drawing; cards and rules start the line.
      assert.doesNotMatch(line, /\S.*[╭╰]/, `${label}: a speech bubble: ${line}`);
    }
  }
});

test("a clean run is announced in plain words that claim nothing", () => {
  const clean = section(styleDoc, "## The clean run");
  assert.ok(clean, "docs/terminal-style.md needs a '## The clean run' section");
  assert.match(clean, /one plain line/i);
  assert.equal(fences(clean).length, 0, "the clean run has no drawing");
  for (const quoted of clean.match(/`[^`]+`/g) ?? []) assert.doesNotMatch(quoted, CLEAN_RUN_BANNED);
});

test("a severity mark is always followed by its word", () => {
  for (const [label, , text] of drawn) {
    for (const [mark, word] of Object.entries(SEVERITY)) {
      const bare = mark.replace("\ufe0f", "");
      for (const piece of text.split(bare).slice(1)) assert.match(piece, new RegExp(`^\\ufe0f?\`? ?\\*{0,2}${word}`), `${label}: "${mark}" without "${word}": ${piece.slice(0, 40)}`);
    }
  }
});

test("every plugin README shows an illustrative run in the style", () => {
  for (const plugin of STYLED) {
    assert.ok(example(plugin), `plugins/${plugin}/README.md needs a styled run under one of: ${EXAMPLE_HEADINGS.join(", ")}`);
    assert.match(example(plugin), /illustrative/i, `plugins/${plugin}/README.md: label the run as illustrative`);
  }
});

test("example runs use at most one emoji per line", () => {
  for (const plugin of STYLED) {
    for (const line of outsideFences(example(plugin))) {
      assert.ok((line.match(new RegExp(EMOJI, "gu")) ?? []).length <= 1, `plugins/${plugin}/README.md: ${line}`);
    }
  }
});

test("spend-review: the reference forbids restyling figures", () => {
  const ref = read("plugins/spend-review/skills/spend-review/references/output-style.md");
  const rule = section(ref, "## Figures are never restyled");
  assert.ok(rule, "the reference needs a '## Figures are never restyled' section");
  assert.match(rule, /character for character/i);
  assert.match(rule, /no rounding/i);
  assert.match(rule, /Totals stay exact/i);
});

test("pr-review: gate results and questions are plain blocks", () => {
  const ref = read("plugins/pr-review/skills/pr-review/references/output-style.md");
  const gate = section(ref, "## Gate and questions");
  assert.ok(gate, "the reference needs a '## Gate and questions' section");
  assert.match(gate, /never inside a card/i);
  assert.match(gate, /no emoji/i);
  const blocks = fences(gate);
  assert.ok(blocks.length >= 3, "show the two gate results and the question block");
  for (const block of blocks) {
    assert.match(block[0], /^=+$/, "a gate or question block opens with a rule of =");
    assert.match(block.at(-1), /^=+$/, "and closes with one");
    assert.match(block[1], /^(GATE|QUESTION FOR YOU)  #/);
  }
  assert.match(section(ref, "## Plain zones") ?? "", /posted to GitHub/i);
});

test("agent-loops: the machine-read lines are documented as bare and are never decorated", () => {
  const ref = read("plugins/agent-loops/skills/agent-loops/references/output-style.md");
  const rules = section(ref, "## Machine-read lines");
  assert.ok(rules, "the reference needs a '## Machine-read lines' section");
  const MACHINE = ["BLOCKED:", "QA PASSED", "BACK TO ENGINEERING"];
  for (const token of [...MACHINE, "PR URL"]) assert.ok(rules.includes(token), `list "${token}"`);
  assert.match(rules, /bare/i);
  assert.match(rules, /no emoji/i);
  assert.match(rules, /alone on the last line/i);
  const style = section(read("plugins/agent-loops/skills/agent-loops/SKILL.md"), "## Output style");
  for (const token of MACHINE) assert.ok(style.includes(token), `SKILL.md Output style must name "${token}"`);
  for (const text of [ref, style, example("agent-loops")]) {
    for (const line of text.split("\n").filter((l) => MACHINE.some((token) => l.includes(token)))) {
      assert.doesNotMatch(line, EMOJI, `emoji on a machine-read line: ${line}`);
      assert.doesNotMatch(line, /[╭╮╰╯│■□█░]/, `decoration on a machine-read line: ${line}`);
    }
  }
});
