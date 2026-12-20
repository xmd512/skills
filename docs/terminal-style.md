# Terminal output style

How every skill in this repo prints in a terminal chat. This file is the canonical guide. Each skill also ships its own `references/output-style.md` with the templates filled in for its real steps, because a plugin is installed on its own and a skill reads only its own folder. `scripts/test/terminal-style.test.mjs` keeps the two in step.

A skill is instructions an agent follows, so its interface is the text the agent prints. That text is rendered as markdown, it is monospace only inside code, and it cannot be redrawn or coloured reliably. The style is designed for those limits.

## Principles
1. **Append-only.** Nothing is redrawn. No spinners, no colour, no cursor movement.
2. **Open-sided.** No closed boxes: a right-hand edge breaks as soon as one character is wider than expected. Structure comes from rule lines and a label grid. Anything aligned goes in a fenced code block: the header is at most 64 columns, the card at most 60, everything else at most 72.
3. **A closed set of marks, each with its word.** Five marks, listed below. A mark never appears without its word.
4. **One line per finished step.** Past tense, with counts. Successes stay one line; only what needs attention is expanded.
5. **Required elements come first.** Styling never replaces or hides something a skill must print: evidence, severity words, exact figures, a question for the user, a notice.
6. **Machine-read and safety-relevant lines stay bare.** Anything a script, a test or another agent parses, and any confirmation question, gate result or warning, is printed on its own line with no mark, rule or decoration.
7. **The card is safe to share.** One summary block at the end, built only from an allow-list of fields.
8. **The last line is the next action.** It starts with `Next:`.
9. **Plain on request.** "Plain", "quiet" or "json-like" output drops the styling.

## The shape of a run

1. **Header**, once.
2. **Progress**, one line each time a step finishes.
3. **The body**, shaped by the skill: findings by area, a spend table, a merge plan, a pipeline. Areas and checks with nothing to report are not printed.
4. **What could not be verified**, as a list.
5. **The card**, once.
6. **Next steps**, at most three, and the `Next:` line last.

## Header

One fenced block, at most 64 columns: a rule line with the skill name set into it, then label rows. The plugin name follows the skill name only when the two differ. Label rows sit on a fixed grid: a two-column gutter, the label right-aligned in six columns, two spaces, the value. There is no title line above it and no emoji in it.

```text
── <skill-name> · <plugin-name> ────────────────────────────────
  target  <repo> @ <branch> (<commit>), a URL or a file
    mode  <read-only, or what it may change>
    note  <the skill's standing note>
```

## Progress

One line per step, printed when the step finishes, on its own in a code span: a mark, `n/N`, two spaces, then a past-tense sentence with the counts the step produced. Lines are never batched, never repeated and never redrawn.

```text
✓ 1/5  <what was read> (<n> files)
✓ 2/5  <what was listed> (<n> items, <n> sources)
x 3/5  <what was compared> (<n> blocker, <n> should fix)
```

- `✓` means the step finished and found nothing that needs attention. The sentence is its word.
- Otherwise the line starts with the ASCII mark of the worst severity the step found, and the counts name that severity in words.
- When a step turns up the first blocker of the run, a skill may print one plain line after that step's line, once: `First blocker: <short title> (<file>). Details in the report.`

## Marks

One closed set for every skill. A mark is always followed by its word; a mark alone is never used.

| In a free-flowing line | In a fenced block or code span | Meaning |
| --- | --- | --- |
| `🛑 blocker` | `x blocker` | must be fixed first |
| `⚠️ should fix` | `! should fix` | a real gap with a clear fix |
| `👀 worth a look` | `o worth a look` | a judgement call |
| `❓ could not verify` | `? could not verify` | needs a dashboard, a document or a person |
| `✅ clear` | `* clear` | nothing found in what could be read; never a claim of compliance |

- The emoji forms go only at the start of a free-flowing line, at most one on a line. They are two columns wide and vary by terminal, so they are **never inside a fenced block or a code span**; there the ASCII forms are used.
- A count may sit between a mark and its word: `x 1 blocker`.
- The only place a mark stands without its word beside it is the run strip of the card, which sits under the row that gives each mark its word.
- `✓` is not a sixth severity: it is used only at the start of a progress line, where the sentence says what was done.
- There are no other emoji: none in titles, none per skill. Skills with their own status words (PASS, WARN, FAIL, NOT CHECKED; merged, needs you, failed; Done, Blocked) print those words exactly and put no symbol in front of them.

## Findings

Findings are free-flowing text, grouped by area under a thin rule heading, most severe first. An area with nothing to report is not printed.

> ─── <Area> ───
>
> 🛑 **blocker** · <short title>
> - Where: `path/to/file:line`
> - Why it matters: <one line>
> - Suggested fix: <the smallest change that closes it>

## The card

One fenced block, printed once at the end of every run, at most 60 columns and 12 rows, ASCII marks only. It replaces a full scoreboard and a separate share card: clear areas are collapsed into a count, and only what needs attention is named.

```text
── <skill-name> ────────────────────────────────── <date> ──
<skill-name> on <repo>: <n> <outcome word>
   marks  x <n> blocker  ! <n> should fix
          o <n> worth a look  ? <n> could not verify
          * <n> clear
   areas  <n> checked, <n> not clear
     run  * ? x * o * ? ! * * *
          x blocker           <area>
          ! should fix        <area>
          +<n> more
    time  <duration>
── <plugin-name> ────────────────────────── safe to share ──
```

- **Top rule:** the skill name, and the date at the right end. **Bottom rule:** the plugin name, and the words `safe to share` at the right end.
- **Line 1** is complete in words on its own: the skill, the repository's short name, the headline count and the outcome word. With no repository, leave `on <repo>` out.
- **`marks`:** a count for each mark the skill uses, each with its word. This row is also the legend for the run strip, so it comes before it.
- **`run`:** the run strip. One mark per checklist area, check, pull request or ticket, in run order, on one row.
- **Named rows:** under the strip, only the areas that are not clear, most severe first, one row each with the area's worst mark and its word. At most four rows; if there are more, three and `+<n> more`.
- **`time`:** the duration, when it is known. Leave the row out otherwise.

**Allow-list.** The card holds only: counts, durations, outcome words, marks, area names from the skill's own fixed checklist, the repository's short name and the date. Never a path, a file name, a URL, an owner or organisation, a username, a branch, a commit, a vendor name, the title of a finding, or any cost or token figure. Those stay in the report above the card.

## Ending

After the card:

1. At most three next steps in all. The most important one is kept for the last line; the others, at most two, are plain lines under `Also:`.
2. The very last line of the run starts with `Next:` and is one concrete action: a command to run where one exists, otherwise the single most important fix with its file and line.

Where a script requires a machine-read line to be alone on the last line, that line stays last and `Next:` goes immediately before it.

## Bars and tables
- A table in the report body is aligned text in a fenced block, with a rule under its heading row.
- A spend or share bar (`█` `░`) is proportional to the exact figure printed beside it. The figure is authoritative: bars never round, restyle or replace a number.
- There are no progress bars.

## Tone
Plain and specific: real counts and real file names, no jokes. A question for the user, a gate result and a warning are printed as plain text on their own lines. If in doubt, plain.

## The clean run
When a run ends with nothing to fix, line 1 of the card says so in the skill's own words, for example `clear, 0 findings`. It describes the run and nothing more: it must not say or imply compliance, certification, clearance or sign-off by anyone.

## Plain output and ASCII fallback
- **The user asks for plain, quiet or json-like output:** no header, progress lines or emoji. Every required element of the report is still printed, as plain text. The card collapses to its first line, and the `Next:` line is still the last line.
- **Rule characters will not render**, or the user asks for ASCII: keep the layout and swap the characters.

| Styled | ASCII |
| --- | --- |
| `─` | `-` |
| `✓` | `ok` |
| `█` `■` | `#` |
| `░` `□` | `.` |
| any emoji | dropped; use the ASCII mark and its word |

## Adding the style to a skill
1. Add a short `## Output style` section to `SKILL.md` that links `references/output-style.md`, says what plain output drops, and says that styling never replaces a required element. Keep it to a few lines; the templates live in the reference.
2. Write `references/output-style.md` with the header, one progress line per step, the card and the fallback table, filled in for that skill.
3. Add the plugin to `STYLED` in `scripts/test/terminal-style.test.mjs` and run `npm run check`.
