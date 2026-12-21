# Output style: agent-loops

How the loop prints in a terminal chat. Output is append-only text: nothing is redrawn and nothing is coloured. There are no closed boxes; anything aligned goes in a fenced code block. Styling never replaces or hides a required element (ticket and PR links, the reason a ticket is blocked, the QA evidence, every card moved and every PR opened), and output is never padded.

## Where the style applies, and where it does not

The style is for the session a person is watching: setup, planning, and run mode in a chat. It is **not** for a phase whose output is read by a machine.

- **A phase run by `scripts/agent-loop.sh`, by `claude -p`, or as a subagent prints plain output only**: no header, no card, no marks, no progress lines, no `Next:` line. Its last lines are parsed.
- **Text written to a ticket, a PR, a comment or the board is plain**, from the templates in `references/templates.md`.
- **What the scripts print is theirs.** Relay it unchanged; do not restyle it or wrap it in anything.

## Machine-read lines

These lines are matched by the runner and by the session that dispatched the phase. Print them bare: exactly these words, at the start of their own line, with no emoji, no mark, no bullet, no bold and no code fence, and nothing after them on the line except what is shown.

| Line | Printed by | Rule |
| --- | --- | --- |
| `BLOCKED: <what is needed>` | Principal Designer, Staff SWE, Principal Security Engineer | on the last line |
| `DESIGN READY` | Principal Designer | on the last line, after the spec link |
| `NO DESIGN NEEDED` | Principal Designer | on the last line |
| the PR URL | Staff SWE | alone on the last line; nothing is printed after it |
| `SECURITY CLEARED` | Principal Security Engineer | on the last line |
| `NO SECURITY IMPACT` | Principal Security Engineer | on the last line |
| `QA PASSED` | Staff QA Tester | on its own line |
| `BACK TO ENGINEERING: <bugs>` | Principal Security Engineer, Staff QA Tester | on its own line |

Nothing ever follows one of these lines in the same message: no card and no `Next:` line. If a message a person is watching must also end with one of them, `Next:` goes immediately before it and the machine-read line stays last.

## Order of a run (run mode, in a chat)
1. Header. Once.
2. For each ticket: the pipeline strip once, then one line per finished phase.
3. The board summary: every card moved and every PR opened.
4. The card. Once.
5. Next steps, with the `Next:` line last.

## Header

One fenced block, at most 64 columns: a rule line with the skill name set into it, then the label rows. Labels are right-aligned in six columns after a two-column gutter. No title line and no emoji.

```text
── agent-loops ─────────────────────────────────────────────────
  target  <board> · <owner>/<repo>
    mode  opens PRs and moves cards; never merges or deploys
    note  the ticket, the PR and the board are the memory
```

## Pipeline strip

When a ticket is picked up, print the strip once, in a fenced block: the ticket and its title, then the six phases and Done. `■` marks a phase that is finished, skipped or under way, `□` one that is not. TPM, Design, SWE, Review, Security and QA stand for Staff TPM, Principal Designer, Staff SWE, Principal SWE (Reviewer), Principal Security Engineer and Staff QA Tester. Print it again only if QA sends the ticket back to engineering.

```text
<ticket>  <title>
TPM ■─> Design ■─> SWE □─> Review □─> Security □─> QA □─> Done □
```

## Progress

One line per phase, printed when the phase finishes and returns, on its own, in a code span: a mark, `n/6`, two spaces, the ticket first so parallel tickets can be told apart, then what the phase did in the past tense with real counts. Relay the link a phase returned as plain text on the next line.

```text
✓ 1/6  <ticket> TPM wrote the ticket (<n> acceptance criteria)
✓ 2/6  <ticket> Designer wrote the spec (<n> states, <n> criteria)
✓ 3/6  <ticket> SWE opened the PR (<n> files, <n> tests)
✓ 4/6  <ticket> Reviewer approved the diff (<n> findings fixed)
✓ 5/6  <ticket> Security cleared the change (<n> findings fixed)
✓ 6/6  <ticket> QA passed the running change (<n> checks)
```

- `✓` when the phase did its job.
- `x 3/6  <ticket> SWE stopped (1 blocker)` when a phase ends Blocked, and `! 6/6  <ticket> QA sent it back (<n> should fix)` when QA returns it. Security sending it back reads `x 5/6  <ticket> Security sent it back (<n> blocker)`.
- When the ticket needs no design, the line still prints, so the numbering holds: `✓ 2/6  <ticket> Design skipped (0 visible changes)`. A change with no security impact reads `✓ 5/6  <ticket> Security found no impact (0 findings)`.

A ticket that stops is also reported in plain words on its own line, with the reason unchanged: `<ticket> is Blocked: <what is needed>` or `<ticket> went back to engineering: <bugs>`. A question for the user is plain text on its own lines.

## Board summary

At the end, one fenced table: every card that moved and every PR opened. `Moved to` uses the board's own column names. Then the totals, and why the run stopped, as plain lines in the same block.

```text
Ticket   Title                    Moved to     PR    Note
────────────────────────────────────────────────────────────────────────
<ticket> <title>                  <column>     <pr>  <note>
────────────────────────────────────────────────────────────────────────
Done <n> · Blocked <n> · In Progress <n> · PRs opened <n>
```

## Marks

The column names are the board's own and stay exactly as written. On a progress line and in the card, tickets map to the shared marks:

| Ticket ended | Mark |
| --- | --- |
| Blocked, or failed twice | `x blocker` |
| sent back, or still in progress | `o worth a look` |
| Done | `* clear` |

A mark is always followed by its word (a count may sit between them). Inside a fenced block or a code span use the ASCII forms; this skill uses these three, and `!` on a progress line when QA sends a ticket back. The emoji forms go only at the start of a free-flowing line. No other emoji.

## Card

After the board summary, on every run in a chat, one fenced block: at most 60 columns and 12 rows, ASCII marks only. It is the summary and the part that is safe to paste elsewhere.

```text
── agent-loops ─────────────────────────────────── <date> ──
agent-loops on <repo>: <n> of <n> to Done, <n> Blocked
   board  <n> tickets: <n> Done, <n> Blocked, <n> open
     PRs  <n> opened, 0 merged: merging is yours
   marks  x <n> blocker  o <n> worth a look  * <n> clear
     run  * * *
    time  <duration>
── agent-loops ──────────────────────────── safe to share ──
```

- **Line 1**, complete in words: the skill, the repository's short name (never the owner or the board), and the ticket counts. Done is the board column, not production: the loop does not merge or deploy, and the line must not suggest it did.
- **`board`:** tickets picked up, by where they ended; `open` is every other column.
- **`PRs`:** pull requests opened. The loop never merges, and the row says so.
- **`marks`:** the tickets counted by mark.
- **`run`:** one mark per ticket, in the order they were picked up.
- **`time`:** how long the run took, if you know; leave the row out otherwise.

**Allow-list.** The card is made to be pasted into a pull request, an issue or a chat, so it holds only: counts, durations, outcome words, marks, the state words, the repository's short name and the date. Never a path, a file name, a URL, an owner or organisation, a username, a branch, a commit, a vendor name, the title of a finding, or any cost or token figure. If a value is not on the list, it stays in the report above the card. Ticket and PR numbers, titles and the reason a ticket is blocked stay in the board summary.

## Ending

After the card:

1. At most three next steps in all for the person: what to merge, what to answer, what to unblock. Keep the most important for the last line; print the others, at most two, as plain lines under `Also:`.
2. The very last line starts with `Next:` and is one concrete action, a command where there is one:

`Next: run /pr-review to merge <pr>`

## Plain output and ASCII fallback

- **The user asks for plain, quiet or json-like output:** print no header, no progress lines and no emoji. Keep every required element of the report, as plain text. The card collapses to its first line, and the `Next:` line is still the last line.
- **Rule characters will not render** (or the user asks for ASCII): keep the layout and swap the characters:

| Styled | ASCII |
| --- | --- |
| `─` | `-` |
| `✓` | `ok` |
| `■` | `#` |
| `□` | `.` |
| any emoji | dropped; use the ASCII mark and its word |
