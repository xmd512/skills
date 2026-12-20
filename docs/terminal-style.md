# Terminal output style

How every skill in this repo prints in a terminal chat. This file is the canonical guide. Each skill also ships its own `references/output-style.md` with the templates filled in for its real steps, because a plugin is installed on its own and a skill reads only its own folder. `scripts/test/terminal-style.test.mjs` keeps the two in step.

A skill is instructions an agent follows, so its interface is the text the agent prints. That text is rendered as markdown, it is monospace only inside code, and it cannot be redrawn or coloured reliably. The style is designed for those limits.

## Principles
1. **Append-only.** Nothing is redrawn. No spinners, no colour, no cursor movement.
2. **72 columns.** Every drawn line fits 72 columns. Anything that must stay aligned (cards, tables, bars) goes in a fenced code block.
3. **Required elements come first.** Styling never replaces or hides something a skill must print: evidence, severity words, exact figures, a question for the user, a notice.
4. **Machine-read and safety-relevant lines stay bare.** Anything a script, a test or another agent parses, and any confirmation question, gate result or warning, is printed on its own line with no emoji, box or joke.
5. **No padding.** Output is never padded to look bigger. Decoration (card, progress lines, share card) stays under about 35 lines a run.
6. **Plain on request.** "Plain", "quiet" or "json-like" output drops all of it.

## The silhouette

Every run has the same shape, so it is recognisable as part of the pack:

1. **Title line**, free-flowing: the skill's one topic emoji, the skill name in bold, the plugin name.
2. **Header card**, once: a rounded box, 62 columns wide, with the skill name, the plugin name, the target, the mode and the standing note.
3. **Progress**, one line before each step: a bar with one cell per step, the counter, and a present-tense line that names what is being read.
4. **The body**, shaped by the skill: findings, a spend table, a merge plan, a pipeline.
5. **A scoreboard** in a fenced block: counts, small bars, totals.
6. **The ending**: a one-line verdict, at most three numbered next steps, one plain sentence that carries the whole result for screen readers and copy-paste, and the share card.

```text
╭────────────────────────────────────────────────────────────╮
│ <skill-name>                                 <plugin-name> │
│ target  <repo> @ <branch> (<commit>), a URL or a file      │
│ mode    <read-only, or what it may change>                 │
│ note    <the skill's standing note>                        │
╰────────────────────────────────────────────────────────────╯
```

Progress lines are printed one at a time, each in a code span or a one-line fenced block, never batched and never repeated:

```text
[■□□□□] 1/5  <what is being read in step 1>
[■■□□□] 2/5  <what is being read in step 2>
[■■■□□] 3/5  <what is being read in step 3>
```

## Severity set

One set for every skill. The mark is always followed by its word; a mark alone is never used.

| Styled | ASCII | Meaning |
| --- | --- | --- |
| `🛑 blocker` | `x blocker` | must be fixed first |
| `⚠️ should fix` | `! should fix` | a real gap with a clear fix |
| `👀 worth a look` | `o worth a look` | a judgement call |
| `❓ could not verify` | `? could not verify` | needs a dashboard, a document or a person |
| `✅ clear` | `* clear` | nothing found in what could be read; never a claim of compliance |

Skills with their own status words (PASS, WARN, FAIL, NOT CHECKED; merged, needs you, failed) keep those words exactly and may put one emoji in front of them on a free-flowing line.

## Emoji
- Emoji are two columns wide and vary by terminal, so they are **never inside a fenced block**: not in a card, a table or a bar. Inside fenced blocks, severity uses the ASCII marks with a legend line.
- They go only at the start of a free-flowing line: the title, a finding, the verdict.
- At most one emoji on a line. Each skill has one topic emoji, used once, in its title line.
- Only widely supported emoji: no joined sequences, no skin tones, no flags.

## Bars and tables
- Progress bar: `■` done, `□` to do, one cell per step.
- Scoreboard bar: `█` per finding and `░` per item that could not be verified, at most five cells, then `+`.
- Zero is printed as `.` in a count column so the non-zero cells stand out.
- A spend or share bar is proportional to the exact figure printed beside it. The figure is authoritative: bars never round, restyle or replace a number.

## Tone
Plain and specific: real counts and real file names, no jokes. A question for the user, a gate result and a warning are printed as plain text on their own lines, never inside a card. If in doubt, plain.

## The clean run
When a run ends with nothing to fix (for checklist reviews: no blocker and no should-fix item), the skill says so in one plain line, in the skill's own words, for example `Nothing to fix in what could be read.` The line describes the run and nothing more: it must not say or imply compliance, certification, clearance or sign-off by anyone.

## The share card
After the scoreboard, a compact card of at most 10 lines to paste into a pull request, an issue or a chat: skill, target, date, the counts, the top finding and the standing note. No URL and no firm name. It is printed when there is at least one finding or on a clean run, and skipped for plain or quiet output.

```text
╭────────────────────────────────────────────────────────────╮
│ <skill-name>                                        <date> │
│ target  <target>                                           │
│ x <n> blocker  ! <n> should fix  o <n> worth a look        │
│ ? <n> could not verify                                     │
│ top     <title of the most severe finding>                 │
│ <standing note>                                            │
╰────────────────────────────────────────────────────────────╯
```

## Plain output and ASCII fallback
- **The user asks for plain, quiet or json-like output:** no card, share card, progress lines or emoji. Every required element is still printed, as plain text.
- **Box characters will not render**, or the user asks for ASCII: keep the layout and swap the characters.

| Styled | ASCII |
| --- | --- |
| `╭ ╮ ╰ ╯` | `+` |
| `─` | `-` |
| `│` | `\|` |
| `■` `█` | `#` |
| `□` `░` | `.` |
| any emoji | dropped; severity uses the ASCII mark and the word |

## Adding the style to a skill
1. Add an `## Output style` section to `SKILL.md`: a few lines that say when each element is printed, what plain output drops, and that styling never replaces a required element. Link `references/output-style.md`.
2. Write `references/output-style.md` with the header card, one progress line per step, the scoreboard, the clean-run line, the share card and the fallback table, filled in for that skill.
3. Add the plugin to `STYLED` in `scripts/test/terminal-style.test.mjs` and run `npm run check`.
