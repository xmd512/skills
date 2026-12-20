# Output style: privacy-policy-check

How this review prints in a terminal chat. Output is append-only text: nothing is redrawn and nothing is coloured. There are no closed boxes; anything aligned goes in a fenced code block. Styling never replaces or hides a required element of the report (the notice, evidence, the severity word, the could-not-verify list), and the report is never padded.

## Order of a run
1. Header. Once.
2. One progress line each time a step finishes.
3. The report: notice, findings by area, could not verify.
4. The card. Once.
5. Next steps, with the `Next:` line last.

## Header

One fenced block, at most 64 columns: a rule line with the skill and the plugin set into it, then the label rows. Labels are right-aligned in six columns after a two-column gutter. Shorten a long target with `...`. No title line and no emoji.

```text
── privacy-policy-check · compliance ───────────────────────────
  target  <repo> @ <branch> (<commit>), or the policy URL
    mode  read-only: reports, edits nothing
    note  checklist review, not legal advice
```

## Progress

When a step finishes, print its line on its own, in a code span: a mark, `n/N`, two spaces, then what was done in the past tense, with real counts from this run in place of the slots. One line per step, in order, never repeated; say nothing else between steps unless you need to ask the user something. You may name what was read (a file, a vendor).

```text
✓ 1/7  Found the policy and its date (<n> files)
✓ 2/7  Settled which services the policy covers (<n> services)
✓ 3/7  Listed what the code collects and sends (<n> fields, <n> vendors)
✓ 4/7  Collected privacy statements outside the policy (<n>)
✓ 5/7  Compared listed vendors with loaded scripts (<n> against <n>)
✓ 6/7  Walked the rest of the checklist (<n> areas)
✓ 7/7  Wrote the report (<n> findings)
```

- `✓` when the step found nothing that needs attention.
- Otherwise start the line with the mark of the worst severity the step found, and name it in the counts: `x 3/7  ... (1 blocker, 2 should fix)`, `? 2/7  ... (1 could not verify)`.
- When a step turns up the first blocker of the run, you may print one plain line after that step's line, once per run. It names the finding and nothing else: `First blocker: <short title> (<file>). Details in the report.`

## Marks

| In a free-flowing line | In a fenced block or code span | Use |
| --- | --- | --- |
| `🛑 blocker` | `x blocker` | finding |
| `⚠️ should fix` | `! should fix` | finding |
| `👀 worth a look` | `o worth a look` | finding |
| `❓ could not verify` | `? could not verify` | the could-not-verify list |
| `✅ clear` | `* clear` | an area with nothing found in what could be read |

This is the whole set. A mark is always followed by its word (a count may sit between them). Emoji go only at the start of a free-flowing line, one per line; inside a fenced block or a code span use the ASCII forms. No other emoji.

## Findings

After the notice, group findings by area. Areas with the most severe finding come first; inside an area, most severe first. An area with nothing to report is not printed. The area heading is a thin rule; findings are free-flowing text so long paths can wrap:

> ─── <Area> ───
>
> 🛑 **blocker** · <short title>
> - Where: `path/to/file:line` · `other/file:line`
> - Why it matters: <one line>
> - Suggested fix: <the smallest change that closes it>

Then the could-not-verify list, one line each (what, and who or what can answer it):

> ❓ **could not verify**
> - <what>: <who or what can answer it>

## Card

After the could-not-verify list, on every run, one fenced block: at most 60 columns and 12 rows, ASCII marks only. It is the summary and the part that is safe to paste elsewhere.

```text
── privacy-policy-check ────────────────────────── <date> ──
privacy-policy-check on <repo>: <n> <outcome word>
   marks  x <n> blocker  ! <n> should fix
          o <n> worth a look  ? <n> could not verify
          * <n> clear
   areas  <n> checked, <n> not clear
     run  * * * * * * * * * * *
          x blocker           <area>
          ! should fix        <area>
          +<n> more
    time  <duration>
── compliance ───────────────────────────── safe to share ──
```

- **Line 1**, complete in words: the skill, the repository's short name, the headline count and the outcome word. Pick the first that applies: `<n> blocker`, `<n> should fix`, `<n> worth a look`, or `clear, 0 findings`. With no repository (a URL was reviewed), leave `on <repo>` out. It describes this checklist run; it never says the project complies with anything.
- **`marks`:** the number of findings per severity and of items that could not be verified, then the number of clear areas; as many per row as fit. Each mark keeps its word.
- **`areas`:** how many areas were checked and how many are not clear. An area that does not apply is left out of both and out of the strip, so name each skipped area on one line just above the card, `Does not apply: <area>, <area>`, so the strip can still be read by position.
- **`run`:** one mark per area, in this order: Scope · Data collected · Vendors and third parties · Cookies and storage · Retention · Legal basis · Rights and contact · Effective date · Children's data · International transfers · Security and other promises. The mark is the worst in that area; `*` when it is clear.
- **Named rows:** only the areas that are not clear, most severe first. At most four rows; if there are more, three and `+<n> more`.
- **`time`:** how long the run took, if you know; leave the row out otherwise.

**Allow-list.** The card is made to be pasted into a pull request, an issue or a chat, so it holds only: counts, durations, outcome words, marks, the area names above, the repository's short name and the date. Never a path, a file name, a URL, an owner or organisation, a username, a branch, a commit, a vendor name, the title of a finding, or any cost or token figure. If a value is not on the list, it stays in the report above the card.

## Ending

After the card:

1. At most three next steps in all, each naming a file or a person. Keep the most important for the last line; print the others, at most two, as plain lines under `Also:`.
2. The very last line starts with `Next:` and is the single most important fix, with its file and line:

`Next: <the fix> in <file>:<line>`

On a run with nothing to fix, `Next:` names who can answer the first could-not-verify item, or, when there is none, reads `Next: nothing to fix in what could be read`.

## Plain output and ASCII fallback

- **The user asks for plain, quiet or json-like output:** print no header, no progress lines and no emoji. Keep every required element of the report, as plain text. The card collapses to its first line, and the `Next:` line is still the last line.
- **Rule characters will not render** (or the user asks for ASCII): keep the layout and swap the characters:

| Styled | ASCII |
| --- | --- |
| `─` | `-` |
| `✓` | `ok` |
| any emoji | dropped; use the ASCII mark and its word |
