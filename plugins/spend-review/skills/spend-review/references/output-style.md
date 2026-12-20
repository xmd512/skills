# Output style: spend-review

How this skill prints in a terminal chat. Output is append-only text: nothing is redrawn and nothing is coloured. Everything drawn goes in a fenced code block and fits 72 columns. Styling never replaces or hides a required element (every figure exactly as the analyzer printed it, the period and currency, each warning, the evidence for each likely-waste item, the columns not found and the checks not run), and output is never padded.

## Figures are never restyled

Copy every amount, share, token count and date from the analyzer output character for character: same digits, same decimals, same separators, no currency symbol added, no rounding, no "about". A bar is drawn beside a figure, never instead of it. Totals stay exact. If the total is unlabelled because some rows state no currency, the tables say so too.

## Order of a run
1. Title line and header card. Once.
2. One progress line before each step.
3. The report: total and period, the breakdowns as tables with bars, likely waste, assumptions and gaps.
4. The ending: the verdict, next steps, the plain sentence, the share card.
5. The policy, when asked: plain markdown from the template, with no decoration.

## Header

The title line is free-flowing text, the only place the topic emoji is used:

> 💰 **spend-review**

Then the card, in one fenced block. Keep the card 62 columns wide; pad each row so the right edge lines up. Name the files by base name, never by full path.

```text
╭────────────────────────────────────────────────────────────╮
│ spend-review                                  spend-review │
│ target  <file.csv> (<n> rows)                              │
│ mode    read-only: local files, nothing uploaded           │
│ note    every figure comes from the data                   │
╰────────────────────────────────────────────────────────────╯
```

## Progress

Before each step, print its line on its own, in a code span or a one-line fenced block. Use 4 as the total when no policy is drafted. A question for the user (which files, which date order, whether pasted data may be written to a temporary file) is plain text on its own lines: never in a card.

```text
[■□□□□] 1/5  Locating the export files
[■■□□□] 2/5  Reading the header row and the cost unit
[■■■□□] 3/5  Running the analyzer
[■■■■□] 4/5  Reading the breakdowns and the waste checks
[■■■■■] 5/5  Drafting the governance policy
```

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

Each item is something to verify, not a conclusion, so it carries the worth-a-look mark, with the word, at the start of a free-flowing line. Quote the analyzer's evidence unchanged.

> 👀 **worth a look** · <check>: <the analyzer's line, figures unchanged>
> - Verify: <what to check, or whom to ask>

Then **Checks not run** and **Columns not found**, as plain lists, exactly as reported. The only mark this skill uses is `👀 worth a look` (ASCII: `o worth a look`); emoji never go inside a fenced block.

## Scoreboard

One fenced block that says what each waste check did. Result is `flagged`, `nothing flagged` or `not run: <reason from the report>`.

```text
Check         Result
────────────────────────────────────────────────────────────────
model-tier    <result>
no-caching    <result>
runaway       <result>
errors        <result>
────────────────────────────────────────────────────────────────
Total: <total, exactly as reported> · <period>
```

## Ending

After the scoreboard, in this order:

1. **Verdict**, one free-flowing line: `<n> likely-waste items to verify; <n> checks not run.` It never states a saving, and never projects a monthly total unless the user asked, labelled as an estimate with its formula. If the analyzer printed a warning that changes how the total should be read, start the verdict with `Read the warning above before the total.` If every check that ran flagged nothing and there is no warning, the verdict is `Nothing flagged by the checks that ran.` and the checks that did not run are still listed above it.
2. **Next steps**: at most three numbered actions, each tied to a finding.
3. **One plain sentence** with the whole result: `spend-review on <files>: total <total> over <period>; largest <dimension> <key> at <cost> (<share>%); <n> items to verify; <n> checks not run.`
4. **The share card** (see Share card).

## Share card

After the plain sentence, when there is at least one item to verify or nothing was flagged, print this card for pasting into an issue or a chat. Same 62 columns as the header card; figures unchanged. No names of people, no keys.

```text
╭────────────────────────────────────────────────────────────╮
│ spend-review                                        <date> │
│ files   <file.csv> · <period>                              │
│ total   <total, exactly as reported>                       │
│ top     <dimension> <key> <cost> (<share>%)                │
│ checks  <n> flagged · <n> nothing flagged · <n> not run    │
│ figures from the export, unrounded                         │
╰────────────────────────────────────────────────────────────╯
```

## Plain output and ASCII fallback

- **The user asks for plain, quiet or json-like output:** print no card, no share card, no progress lines and no emoji. Keep every required element, as plain text.
- **Box characters will not render** (or the user asks for ASCII): keep the layout and swap the characters:

| Styled | ASCII |
| --- | --- |
| `╭ ╮ ╰ ╯` | `+` |
| `─` | `-` |
| `│` | `\|` |
| `■` `█` | `#` |
| `□` `░` | `.` |
| any emoji | dropped; severity uses the ASCII mark and the word |
