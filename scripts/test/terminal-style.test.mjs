// The terminal output style (docs/terminal-style.md) is applied the same way
// by every styled skill: drawn templates fit the width, emoji stay out of
// aligned blocks, severity marks keep their word, each character is complete.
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
const BUBBLE_WIDTH = 44;
const BUBBLE_TEXT = 40;
const SEVERITY = { "🛑": "blocker", "⚠️": "should fix", "👀": "worth a look", "❓": "could not verify", "✅": "clear" };
const ASCII_MARKS = ["x blocker", "! should fix", "o worth a look", "? could not verify"];
const EMOJI = /\p{Extended_Pictographic}/u;
const BOX = /[╭╮╰╯│─]/;
const STAMP_BANNED = /compliant|certified|approved|legal/i;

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
const crew = Object.fromEntries(section(styleDoc, "## The crew").split(/^### /m).slice(1).map((block) => {
  const field = (label) => block.match(new RegExp(`^- \\*\\*${label}:\\*\\* (.+)$`, "m"))?.[1];
  return [block.split("\n")[0].trim(), { block, title: field("Title"), plugin: field("Works in")?.replaceAll("`", ""), bio: field("Bio"), signoff: field("Sign-off")?.replaceAll("`", ""), rare: field("Rare line")?.replaceAll("`", "") }];
}));
const example = (plugin) => EXAMPLE_HEADINGS.map((h) => section(read("plugins", plugin, "README.md"), h)).find((text) => text && fences(text, "text").some((block) => block.some((line) => BOX.test(line)))) ?? "";
const skills = STYLED.flatMap((plugin) => dirs("plugins", plugin, "skills").map((skill) => ({ plugin, skill, dir: join("plugins", plugin, "skills", skill) })));
const characterOf = (plugin) => Object.entries(crew).find(([, c]) => c.plugin === plugin) ?? [];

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

test("the crew: every styled plugin has one character with a title, bio, sign-off and rare line", () => {
  for (const plugin of STYLED) {
    const [name, c] = characterOf(plugin);
    assert.ok(name, `no character works in ${plugin}`);
    for (const key of ["title", "bio", "signoff", "rare"]) assert.ok(c[key], `${name}: missing ${key}`);
    assert.ok(columns(c.signoff) <= BUBBLE_TEXT, `${name}: sign-off is longer than ${BUBBLE_TEXT} columns`);
    assert.ok(columns(c.rare) <= BUBBLE_TEXT, `${name}: rare line is longer than ${BUBBLE_TEXT} columns`);
  }
  const plugins = Object.values(crew).map((c) => c.plugin);
  assert.equal(new Set(plugins).size, plugins.length, "one character per plugin");
});

test("the crew: each character is plain ASCII, at most 5 lines tall, with three expressions", () => {
  for (const [name, c] of Object.entries(crew)) {
    const [art] = fences(c.block);
    assert.ok(art, `${name}: no drawing`);
    assert.match(art[0], /steady\s+alert\s+pleased/, `${name}: label the three expressions`);
    assert.ok(art.length - 1 <= 5, `${name}: taller than 5 lines`);
    for (const line of art) assert.match(line, /^[\x20-\x7e]*$/, `${name}: only plain ASCII in the drawing`);
    const faces = art.slice(1).find((line) => /o.o/.test(line));
    assert.ok(faces, `${name}: no steady face`);
    assert.match(faces, /o.o.+O.O.+\^.\^/, `${name}: steady, alert and pleased differ in the eyes`);
  }
});

test("the root README introduces the whole crew", () => {
  const meet = section(read("README.md"), "## Meet the crew");
  assert.ok(meet, "README.md needs a '## Meet the crew' section");
  for (const [name, c] of Object.entries(crew)) for (const part of [name, c.title, c.bio, c.plugin]) assert.ok(meet.includes(part), `Meet the crew is missing "${part}"`);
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

  test(`${skill}: the reference carries its character, sign-off, rare line and fallback`, () => {
    const ref = read(dir, "references/output-style.md");
    const [name, c] = characterOf(plugin);
    const [art] = fences(c.block);
    for (const line of art.slice(1)) assert.ok(ref.includes(line.slice(0, 14).trimEnd()), `${name}'s drawing differs from docs/terminal-style.md`);
    assert.ok(ref.includes(c.signoff), "sign-off");
    assert.ok(ref.includes(c.rare), "rare line");
    assert.match(ref, /## Plain output and ASCII fallback/);
    assert.match(ref, /at most three times/);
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

  test(`${skill}: bubble lines fit ${BUBBLE_TEXT} characters`, () => {
    const ref = read(dir, "references/output-style.md");
    const lines = (section(ref, "## Bubble lines") ?? "").split("\n").filter((l) => /^\s*- `/.test(l)).map((l) => l.match(/`([^`]+)`/)[1]);
    assert.ok(lines.length >= 6, "list the allowed lines for each moment under '## Bubble lines'");
    for (const line of lines) assert.ok(columns(line) <= BUBBLE_TEXT, `too long: ${line}`);
  });

  test(`${skill}: the stamp is small and claims nothing`, () => {
    const [stamp] = fences(section(read(dir, "references/output-style.md"), "## Stamp") ?? "");
    assert.ok(stamp, "the Stamp section needs a fenced drawing");
    assert.ok(stamp.length <= 7, "at most 7 lines");
    for (const line of stamp) assert.ok(columns(line) <= 30, `wider than 30 columns: ${line}`);
    assert.doesNotMatch(stamp.join("\n"), STAMP_BANNED);
  });

  test(`${skill}: the share card is at most 10 lines, with no URL`, () => {
    const [card] = fences(section(read(dir, "references/output-style.md"), "## Share card") ?? "");
    assert.ok(card, "the Share card section needs a fenced template");
    assert.ok(card.length <= 10, "at most 10 lines");
    assert.doesNotMatch(card.join("\n"), /https?:|www\.|xavier/i);
    assert.match(card.join("\n"), /checked by \w+/);
  });
}

test(`every drawn line fits ${WIDTH} columns`, () => {
  for (const [label, blocks] of drawn) for (const line of blocks.flat()) assert.ok(columns(line) <= WIDTH, `${label}: ${columns(line)} columns: ${line}`);
});

test("no emoji inside a fenced block", () => {
  for (const [label, blocks] of drawn) for (const line of blocks.flat()) assert.doesNotMatch(line, EMOJI, `${label}: ${line}`);
});

test(`speech bubbles are at most ${BUBBLE_WIDTH} columns wide`, () => {
  for (const [label, blocks] of drawn) {
    for (const line of blocks.flat()) {
      const at = [...line].findIndex((ch) => BOX.test(ch));
      if (at < 8 || BOX.test(line.trimStart()[0])) continue; // a card or rule, not a bubble beside a character
      assert.ok(columns(line) - at <= BUBBLE_WIDTH, `${label}: bubble is ${columns(line) - at} columns: ${line}`);
    }
  }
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

test("pr-review: gate results and questions are plain blocks, and the character stays out of the middle", () => {
  const ref = read("plugins/pr-review/skills/pr-review/references/output-style.md");
  const gate = section(ref, "## Gate and questions");
  assert.ok(gate, "the reference needs a '## Gate and questions' section");
  assert.match(gate, /never inside a bubble/i);
  assert.match(gate, /no emoji/i);
  const blocks = fences(gate);
  assert.ok(blocks.length >= 3, "show the two gate results and the question block");
  for (const block of blocks) {
    assert.match(block[0], /^=+$/, "a gate or question block opens with a rule of =");
    assert.match(block.at(-1), /^=+$/, "and closes with one");
    assert.match(block[1], /^(GATE|QUESTION FOR YOU)  #/);
  }
  assert.match(section(ref, "## Plain zones") ?? "", /posted to GitHub/i);
  assert.match(ref, /only at the start and at the end/i);
});

test("spend-review: the reference forbids restyling figures", () => {
  const ref = read("plugins/spend-review/skills/spend-review/references/output-style.md");
  const rule = section(ref, "## Figures are never restyled");
  assert.ok(rule, "the reference needs a '## Figures are never restyled' section");
  assert.match(rule, /character for character/i);
  assert.match(rule, /no rounding/i);
  assert.match(rule, /Totals stay exact/i);
});

test("pr-review: gate results and questions are plain blocks, and the character stays out of the middle", () => {
  const ref = read("plugins/pr-review/skills/pr-review/references/output-style.md");
  const gate = section(ref, "## Gate and questions");
  assert.ok(gate, "the reference needs a '## Gate and questions' section");
  assert.match(gate, /never inside a bubble/i);
  assert.match(gate, /no emoji/i);
  const blocks = fences(gate);
  assert.ok(blocks.length >= 3, "show the two gate results and the question block");
  for (const block of blocks) {
    assert.match(block[0], /^=+$/, "a gate or question block opens with a rule of =");
    assert.match(block.at(-1), /^=+$/, "and closes with one");
    assert.match(block[1], /^(GATE|QUESTION FOR YOU)  #/);
  }
  assert.match(section(ref, "## Plain zones") ?? "", /posted to GitHub/i);
  assert.match(ref, /only at the start and at the end/i);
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


