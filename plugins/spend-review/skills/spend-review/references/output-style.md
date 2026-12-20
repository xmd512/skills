# Output style: spend-review

How this skill prints in a terminal chat. Output is append-only text: nothing is redrawn and nothing is coloured. There are no closed boxes; anything aligned goes in a fenced code block. Styling never replaces or hides a required element (every figure exactly as the analyzer printed it, the period and currency, each warning, the evidence for each likely-waste item, the columns not found and the checks not run), and output is never padded.

## Figures are never restyled

Copy every amount, share, token count and date from the analyzer output character for character: same digits, same decimals, same separators, no currency symbol added, no rounding, no "about". A bar is drawn beside a figure, never instead of it. Totals stay exact. If the total is unlabelled because some rows state no currency, the tables say so too.

## Order of a run
1. Header. Once.
2. One progress line each time a step finishes.
3. The report: total and period, the breakdowns as tables with bars, likely waste, assumptions and gaps.
4. The card. Once. It holds no amounts.
5. Next steps, with the `Next:` line last.
6. The policy, when asked: plain markdown from the template, with no decoration.

## Header

One fenced block, at most 64 columns: a rule line with the skill name set into it, then the label rows. Labels are right-aligned in six columns after a two-column gutter. No title line and no emoji. Name the files by base name, never by full path.

```text
── spend-review ────────────────────────────────────────────────
  target  <file.csv> (<n> rows)
    mode  read-only: local files, nothing uploaded
    note  every figure comes from the data
```

## Progress

When a step finishes, print its line on its own, in a code span: a mark, `n/N`, two spaces, then what was done in the past tense with real counts in place of the slots. Use 4 as the total when no policy is drafted. Progress lines carry counts, never amounts. A question for the user (which files, which date order, whether pasted data may be written to a temporary file) is plain text on its own lines.

```text
✓ 1/5  Located the export files (<n> files)
✓ 2/5  Read the header row and the cost unit (<n> columns)
✓ 3/5  Ran the analyzer (<n> rows, <n> left out)
✓ 4/5  Read the breakdowns and waste checks (<n> flagged, <n> not run)
✓ 5/5  Drafted the governance policy (<n> rules)
```

- `✓` when the step raised nothing.
- When step 4 finds likely waste, start its line with `o` and name the severity: `o 4/5  Read the breakdowns and waste checks (2 worth a look, 2 not run)`.

## Breakdowns

One fenced table per breakdown that the columns allow, highest first, with the heading the analyzer prints (it names the column). The bar is 20 cells: one `█` per full five percent of the share, `░` for the rest. A row under five percent has an empty bar and its exact figures. When the analyzer leaves a breakdown out, name the missing column instead of drawing a table.

```text
By <dimension> (column "<column>")
                               <currency>   Share
<key>  <bar>                       <cost>  <share>
<key>  <bar>                       <cost>  <share>
─────────────────────────────────────────────────
Total                             <total>
```

## Likely waste

Each item is something to verify, not a conclusion, so it carries the worth-a-look mark, with the word, at the start of a free-flowing line. Quote the analyzer's evidence unchanged. A check that flagged nothing is not printed.

> 👀 **worth a look** · <check>: <the analyzer's line, figures unchanged>
> - Verify: <what to check, or whom to ask>

Then **Checks not run** and **Columns not found**, as plain lists, exactly as reported.

## Marks

| Result of a waste check | Mark |
| --- | --- |
| flagged | `o worth a look` |
| not run | `? could not verify` |
| nothing flagged | `* clear` |

A mark is always followed by its word (a count may sit between them). Inside a fenced block or a code span use the ASCII forms; this skill uses these three. The emoji forms go only at the start of a free-flowing line. No other emoji.

## Card

After the lists, on every run, one fenced block: at most 60 columns and 12 rows, ASCII marks only. It is the summary and the part that is safe to paste elsewhere, so it holds **no amounts, no shares, no token counts, no currency and no file names**: only how much data was read and what the checks did.

```text
── spend-review ────────────────────────────────── <date> ──
spend-review on <n> exports: <n> of 4 checks flagged
    data  <n> rows, <n> days with data
  checks  <n> flagged, <n> nothing flagged, <n> not run
   marks  o <n> worth a look  ? <n> could not verify
          * <n> clear
     run  * * * *
          o worth a look      <check>
          ? could not verify  <check>
    time  <duration>
── spend-review ─────────────────────────── safe to share ──
```

- **Line 1**, complete in words: the skill, the number of export files, and how many of the checks flagged something. When none did: `0 of 4 checks flagged`. It never states a saving or a total.
- **`data`:** rows analysed and days with data. Counts only.
- **`checks`:** what the four waste checks did.
- **`marks`:** the same checks counted by mark.
- **`run`:** one mark per check, in this order: model-tier · no-caching · runaway · errors.
- **Named rows:** the checks that are not clear, flagged first.
- **`time`:** how long the run took, if you know; leave the row out otherwise.

**Allow-list.** The card is made to be pasted into a pull request, an issue or a chat, so it holds only: counts, durations, outcome words, marks, the four check names above, the repository's short name and the date. Never a path, a file name, a URL, an owner or organisation, a username, a branch, a commit, a vendor name, the title of a finding, or any cost or token figure. If a value is not on the list, it stays in the report above the card. Team, project, key and model names stay in the report.

## Ending

After the card:

1. If the analyzer printed a warning that changes how the total should be read, say so first, in one plain line: `Read the warning above before the total.`
2. At most three next steps in all, each tied to a finding. Keep the most important for the last line; print the others, at most two, as plain lines under `Also:`. Never state a saving, and never project a monthly total unless the user asked, labelled as an estimate with its formula.
3. The very last line starts with `Next:` and is the first thing to verify:

`Next: <what to verify first, and where or with whom>`

When every check that ran flagged nothing and there is no warning, the last line is `Next: nothing flagged by the checks that ran`, and the checks that did not run are still listed above.

## Plain output and ASCII fallback

- **The user asks for plain, quiet or json-like output:** print no header, no progress lines and no emoji. Keep every required element of the report, as plain text. The card collapses to its first line, and the `Next:` line is still the last line.
- **Rule characters will not render** (or the user asks for ASCII): keep the layout and swap the characters:

| Styled | ASCII |
| --- | --- |
| `─` | `-` |
| `✓` | `ok` |
| `█` | `#` |
| `░` | `.` |
| any emoji | dropped; use the ASCII mark and its word |
