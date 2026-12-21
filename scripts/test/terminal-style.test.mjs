// The terminal output style (docs/terminal-style.md) is applied the same way
// by every styled skill: an open-sided header, one past-tense line per
// finished step, a closed set of marks that keep their words, one summary
// card built from an allow-list, and `Next:` as the last line.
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
const STYLED = ["compliance", "agent-a11y", "spend-review", "pr-review", "agent-loops", "mobile-a11y"];
// A plugin README shows the look under one of these headings.
const EXAMPLE_HEADINGS = ["## Example run", "## Example chat output"];
const WIDTH = 72;
const HEADER_WIDTH = 64;
const CARD_WIDTH = 60;
const CARD_ROWS = 12;
const SEVERITY = { "🛑": "blocker", "⚠️": "should fix", "👀": "worth a look", "❓": "could not verify", "✅": "clear" };
const ASCII = { x: "blocker", "!": "should fix", o: "worth a look", "?": "could not verify", "*": "clear" };
const EMOJI = /\p{Extended_Pictographic}/u;
const BOX = /[╭╮╰╯┌┐└┘│┃]/;
// What a card may never hold: paths, addresses, URLs, money, file names, commits.
const CARD_BANNED = [[/\//, "a slash (path, URL or owner/repo)"], [/@/, "an @"], [/http/i, "a URL"], [/[$€£]/, "a currency sign"],
  [/\b\d[\d,.]* ?(USD|EUR|GBP|dollars?|tokens?)\b/i, "a cost or token figure"], [/\w\.[a-z]{2,4}\b/, "a file name"], [/\b[0-9a-f]{7,40}\b/, "a commit"]];
const PAST = /\b(\w+ed|found|read|wrote|ran|built|sent)\b/i;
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
// Fenced blocks as arrays of lines.
const fences = (text) => {
  const blocks = [];
  let open = null;
  for (const line of text.split("\n")) {
    const m = line.match(/^\s*```(\w*)\s*$/);
    if (m && open === null) open = [];
    else if (m) { blocks.push(open); open = null; }
    else if (open) open.push(line);
  }
  return blocks;
};
const outsideFences = (text) => {
  let open = false;
  return text.split("\n").filter((line) => { if (/^\s*```/.test(line)) { open = !open; return false; } return !open; });
};
const isCard = (block) => /safe to share ──$/.test(block.at(-1) ?? "");
const isProgress = (line) => /^(✓|[x!o?]) \d+\/\d+  /.test(line);

const styleDoc = read("docs", "terminal-style.md");
const example = (plugin) => EXAMPLE_HEADINGS.map((h) => section(read("plugins", plugin, "README.md"), h)).find((text) => text && fences(text).some(isCard)) ?? "";
const skills = STYLED.flatMap((plugin) => dirs("plugins", plugin, "skills").map((skill) => ({ plugin, skill, dir: join("plugins", plugin, "skills", skill) })));
const refOf = (dir) => (existsSync(join(root, dir, "references/output-style.md")) ? read(dir, "references/output-style.md") : "");

// Every file the style touches: [label, full text].
const styled = [
  ["docs/terminal-style.md", styleDoc],
  ...skills.map(({ dir }) => [join(dir, "references/output-style.md"), refOf(dir)]),
  ...skills.map(({ dir }) => [join(dir, "SKILL.md"), read(dir, "SKILL.md")]),
  ...STYLED.map((plugin) => [`plugins/${plugin}/README.md`, read("plugins", plugin, "README.md")]),
];
// The part of a file that holds drawn templates: all of a reference or the guide,
// the Output style section of a SKILL.md, the example run of a README.
const drawn = (label, text) => (label.endsWith("SKILL.md") ? section(text, "## Output style") ?? "" : label.endsWith("README.md") ? example(label.split("/")[1]) : text);
const cards = styled.flatMap(([label, text]) => fences(text).filter(isCard).map((block) => [label, block]));

test("the style guide defines the widths, the closed set of marks and the plain mode", () => {
  assert.match(styleDoc, /at most 64 columns/);
  assert.match(styleDoc, /at most 60 columns and 12 rows/);
  const set = section(styleDoc, "## Marks");
  assert.ok(set, "docs/terminal-style.md needs a '## Marks' section");
  for (const [mark, word] of Object.entries(SEVERITY)) {
    assert.ok(set.includes(`${mark} ${word}`), `the marks are missing "${mark} ${word}"`);
    assert.equal(styleDoc.split(`| \`${mark} ${word}\``).length, 2, `"${mark} ${word}" must be defined in exactly one table row`);
  }
  for (const [mark, word] of Object.entries(ASCII)) assert.ok(set.includes(`\`${mark} ${word}\``), `the marks are missing the ASCII form "${mark} ${word}"`);
  assert.equal(set.split("\n").filter((l) => /^\| `/.test(l)).length, 5, "the set is closed: five marks");
  assert.doesNotMatch(set, /may put (one|an) emoji/i, "skills may not add emoji to their own status words");
  assert.match(styleDoc, /plain/i);
  assert.match(styleDoc, /quiet/i);
});

for (const { plugin, skill, dir } of skills) {
  test(`${skill}: SKILL.md has a short Output style section that links its own reference`, () => {
    const style = section(read(dir, "SKILL.md"), "## Output style");
    assert.ok(style, "SKILL.md needs a '## Output style' section");
    assert.ok(style.includes("(references/output-style.md)"), "link references/output-style.md");
    assert.ok(existsSync(join(root, dir, "references/output-style.md")), "references/output-style.md is missing");
    assert.match(style, /plain/i, "say what plain output drops");
    assert.match(style, /never (replaces|hides)/i, "say that styling never replaces a required element");
    assert.doesNotMatch(style, /https?:/, "no links in the Output style section");
    assert.ok(style.trim().split("\n").filter(Boolean).length <= 6, "keep it to a few lines; the templates live in the reference");
  });

  test(`${skill}: the header is an open rule and a label grid, with the plugin named only when it differs`, () => {
    const ref = refOf(dir);
    const [head] = fences(section(ref, "## Header") ?? "");
    assert.ok(head, "the Header section needs the header in a fenced block");
    const title = head[0].match(/^── (\S+)(?: · (\S+))? ─+$/);
    assert.ok(title, `the first line is a rule with the skill name set into it: ${head[0]}`);
    assert.equal(title[1], skill, "the rule names the skill");
    assert.equal(title[2], plugin === skill ? undefined : plugin, "the plugin name is shown only when it differs from the skill name");
    for (const line of head.slice(1)) assert.match(line, /^ {2}[ a-z]{6} {2}\S/, `label rows sit on the grid (two-column gutter, six-column label): ${line}`);
    for (const label of ["target", "mode", "note"]) assert.ok(head.some((l) => l.slice(2, 8).trim() === label), `the header has a ${label} row`);
    for (const line of head) assert.ok(columns(line) <= HEADER_WIDTH, `wider than ${HEADER_WIDTH} columns: ${line}`);
    assert.match(ref, /## Plain output and ASCII fallback/);
    assert.match(section(ref, "## Plain output and ASCII fallback"), /collapses to its first line/);
  });

  test(`${skill}: one progress line per finished step, past tense, with n/N and no bar`, () => {
    const prog = section(refOf(dir), "## Progress") ?? "";
    const lines = fences(prog).flat().map((l) => l.match(/^✓ (\d+)\/(\d+) {2}(.+)$/)).filter(Boolean);
    assert.ok(lines.length >= 3, "the Progress section needs its lines in a fenced block");
    lines.forEach(([, n, total, sentence], i) => {
      assert.equal(Number(n), i + 1, "steps are numbered in order");
      assert.equal(Number(total), lines.length, "the total equals the number of lines");
      assert.match(sentence, PAST, `past tense: ${sentence}`);
      assert.doesNotMatch(sentence, /^(\S+ )?\w+ing\b/, `not the present participle: ${sentence}`);
    });
    assert.ok(lines.filter(([, , , s]) => /\(.*(<n>|\d).*\)/.test(s)).length >= lines.length - 1, "progress lines carry counts");
    assert.match(prog, /finish/i, "say that the line is printed when the step finishes");
  });

  test(`${skill}: the card is open-sided, at most ${CARD_WIDTH} columns and ${CARD_ROWS} rows, and named for the skill and the plugin`, () => {
    const [card] = fences(section(refOf(dir), "## Card") ?? "");
    assert.ok(card && isCard(card), "the Card section needs the card in a fenced block");
    assert.match(card[0], new RegExp(`^── ${skill} ─+ <date> ──$`), "the top rule holds the skill name and the date");
    assert.match(card.at(-1), new RegExp(`^── ${plugin} ─+ safe to share ──$`), "the bottom rule holds the plugin name and 'safe to share'");
    assert.ok(card[1].startsWith(`${skill}`), "line 1 starts with the skill and is complete in words");
    const labels = card.slice(2, -1).map((l) => l.slice(2, 8).trim());
    assert.ok(labels.includes("marks") && labels.includes("run"), "the card has a marks row and a run strip");
    assert.ok(labels.indexOf("marks") < labels.indexOf("run"), "the marks row is the legend, so it comes before the run strip");
    assert.match(section(refOf(dir), "## Card"), /\*\*Allow-list\.\*\*/, "the reference states the allow-list");
  });

  test(`${skill}: the run ends with a Next: line`, () => {
    const ending = section(refOf(dir), "## Ending");
    assert.ok(ending, "the reference needs an '## Ending' section");
    assert.match(ending, /last line starts with `Next:`/, "say that the last line starts with Next:");
    assert.match(ending, /^`Next: .+`$|^- .*`Next: .+`/m, "show the Next: line");
  });
}

test("every example run ends with a Next: line", () => {
  for (const plugin of STYLED) {
    const last = example(plugin).split("\n").filter((l) => l.trim()).at(-1) ?? "";
    assert.match(last, /^Next: \S/, `plugins/${plugin}/README.md: the last line of the example is "${last}"`);
  }
});

test(`every drawn line fits ${WIDTH} columns`, () => {
  for (const [label, text] of styled) for (const line of fences(drawn(label, text)).flat()) assert.ok(columns(line) <= WIDTH, `${label}: ${columns(line)} columns: ${line}`);
});

test("no closed boxes: no box corner or vertical bar in any fenced block", () => {
  for (const [label, text] of styled) for (const line of fences(text).flat()) assert.doesNotMatch(line, BOX, `${label}: ${line}`);
});

test("no progress bars", () => {
  for (const [label, text] of styled) assert.doesNotMatch(text, /\[[■□]+\] ?\d+\/\d+/, `${label}: a progress bar`);
});

test(`every card is at most ${CARD_WIDTH} columns and ${CARD_ROWS} rows`, () => {
  assert.ok(cards.length >= skills.length + STYLED.length, "every reference and every example run has a card");
  for (const [label, card] of cards) {
    assert.ok(card.length <= CARD_ROWS, `${label}: the card has ${card.length} rows`);
    for (const line of card) assert.ok(columns(line) <= CARD_WIDTH, `${label}: ${columns(line)} columns: ${line}`);
    assert.match(card[0], /^── \S+ ─+ \S+ ──$/, `${label}: the card opens with a rule: ${card[0]}`);
  }
});

test("a card holds only what is on the allow-list", () => {
  for (const [label, card] of cards) {
    for (const line of card) for (const [banned, what] of CARD_BANNED) assert.doesNotMatch(line, banned, `${label}: the card holds ${what}: ${line}`);
  }
});

test("no emoji inside a fenced block or a code span", () => {
  for (const [label, text] of styled) {
    for (const line of fences(text).flat()) assert.doesNotMatch(line, EMOJI, `${label}: ${line}`);
    if (label.endsWith("README.md")) for (const span of outsideFences(text).join("\n").match(/`[^`\n]+`/g) ?? []) if (isProgress(span.slice(1, -1))) assert.doesNotMatch(span, EMOJI, `${label}: ${span}`);
  }
});

test("every mark in a fenced block is ASCII and keeps its word, or sits in the run strip under its legend", () => {
  const wordAfter = (rest, mark) => new RegExp(`^(?:(?:\\d+|<n>) )?${ASCII[mark]}\\b`).test(rest);
  for (const [label, text] of styled) {
    for (const block of fences(text)) {
      const legend = new Set();
      for (const line of block) {
        const progress = line.match(/^([x!o?]) \d+\/\d+ {2}(.+)$/);
        if (progress) { assert.ok(progress[2].includes(ASCII[progress[1]]), `${label}: "${progress[1]}" without "${ASCII[progress[1]]}": ${line}`); continue; }
        if (!isCard(block)) continue;
        if (line.slice(2, 8).trim() === "run") {
          for (const mark of line.slice(10).trim().split(" ")) {
            assert.ok(mark in ASCII, `${label}: "${mark}" is not one of the marks: ${line}`);
            assert.ok(legend.has(mark), `${label}: "${mark}" is in the run strip but no row above gives its word: ${line}`);
          }
          continue;
        }
        for (const m of line.matchAll(/(?:^|\s)([x!o?*]) (?=\S)/g)) {
          assert.ok(wordAfter(line.slice(m.index + m[0].length), m[1]), `${label}: "${m[1]}" without "${ASCII[m[1]]}": ${line}`);
          legend.add(m[1]);
        }
      }
    }
  }
});

test("an emoji mark is always followed by its word, and there are no other emoji", () => {
  const allowed = new Set(Object.keys(SEVERITY).map((m) => m.replace("\ufe0f", "")));
  for (const [label, text] of styled) {
    for (const [mark, word] of Object.entries(SEVERITY)) {
      const bare = mark.replace("\ufe0f", "");
      for (const piece of text.split(bare).slice(1)) assert.match(piece, new RegExp(`^\\ufe0f?\`? ?\\*{0,2}${word}`), `${label}: "${mark}" without "${word}": ${piece.slice(0, 40)}`);
    }
    for (const found of text.match(new RegExp(EMOJI, "gu")) ?? []) assert.ok(allowed.has(found), `${label}: "${found}" is not one of the five marks`);
  }
});

test("no mascot character, speech bubble or sign-off in any styled file", () => {
  for (const [label, text] of [...styled, ["README.md", read("README.md")]]) {
    const name = text.match(CHARACTER_NAME);
    assert.equal(name, null, `${label}: a character is named: "${name?.[0]}"`);
    assert.doesNotMatch(text, /^## (Meet the crew|The crew|Bubble lines|Stamp)$/m, `${label}: a character section`);
    assert.doesNotMatch(text, /speech bubble|sign-off line|rare line/i, `${label}: character vocabulary`);
    for (const line of fences(text).flat()) assert.doesNotMatch(line, FACE, `${label}: a drawn face: ${line}`);
  }
});

test("a clean run is announced in plain words that claim nothing", () => {
  const clean = section(styleDoc, "## The clean run");
  assert.ok(clean, "docs/terminal-style.md needs a '## The clean run' section");
  assert.equal(fences(clean).length, 0, "the clean run has no drawing");
  for (const quoted of clean.match(/`[^`]+`/g) ?? []) assert.doesNotMatch(quoted, CLEAN_RUN_BANNED);
});

test("every plugin README shows an illustrative run in the style", () => {
  for (const plugin of STYLED) {
    assert.ok(example(plugin), `plugins/${plugin}/README.md needs a styled run under one of: ${EXAMPLE_HEADINGS.join(", ")}`);
    assert.match(example(plugin), /illustrative/i, `plugins/${plugin}/README.md: label the run as illustrative`);
    const [head] = fences(example(plugin));
    assert.match(head[0], new RegExp(`^── \\S+${plugin === "compliance" ? " · compliance" : ""} ─+$`), `plugins/${plugin}/README.md: the run opens with the header rule`);
  }
});

test("example runs use at most one emoji per line", () => {
  for (const plugin of STYLED) {
    for (const line of outsideFences(example(plugin))) {
      assert.ok((line.match(new RegExp(EMOJI, "gu")) ?? []).length <= 1, `plugins/${plugin}/README.md: ${line}`);
    }
  }
});

test("spend-review: the reference forbids restyling figures, and the card holds no amounts", () => {
  const ref = read("plugins/spend-review/skills/spend-review/references/output-style.md");
  const rule = section(ref, "## Figures are never restyled");
  assert.ok(rule, "the reference needs a '## Figures are never restyled' section");
  assert.match(rule, /character for character/i);
  assert.match(rule, /no rounding/i);
  assert.match(rule, /Totals stay exact/i);
  assert.match(section(ref, "## Card"), /no amounts/i);
  for (const [label, card] of cards.filter(([l]) => l.includes("spend-review"))) for (const line of card.slice(1, -1)) assert.doesNotMatch(line, /\d\.\d/, `${label}: a decimal figure in the card: ${line}`);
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
  assert.match(rules, /`Next:` goes immediately before/, "where a machine-read line must be last, Next: goes immediately before it");
  const style = section(read("plugins/agent-loops/skills/agent-loops/SKILL.md"), "## Output style");
  for (const token of MACHINE) assert.ok(style.includes(token), `SKILL.md Output style must name "${token}"`);
  for (const text of [ref, style, example("agent-loops")]) {
    for (const line of text.split("\n").filter((l) => MACHINE.some((token) => l.includes(token)))) {
      assert.doesNotMatch(line, EMOJI, `emoji on a machine-read line: ${line}`);
      assert.doesNotMatch(line, /[╭╮╰╯│■□█░✓]/, `decoration on a machine-read line: ${line}`);
    }
  }
});
