# Output style: agent-loops

How the loop prints in a terminal chat. Output is append-only text: nothing is redrawn and nothing is coloured. Everything drawn goes in a fenced code block and fits 72 columns. Styling never replaces or hides a required element (ticket and PR links, the reason a ticket is blocked, the QA evidence, every card moved and every PR opened), and output is never padded.

## Where the style applies, and where it does not

The style is for the session a person is watching: setup, planning, and run mode in a chat. It is **not** for a phase whose output is read by a machine.

- **A phase run by `scripts/agent-loop.sh`, by `claude -p`, or as a subagent prints plain output only**: no card, no emoji, no progress lines. Its last lines are parsed.
- **Text written to a ticket, a PR, a comment or the board is plain**, from the templates in `references/templates.md`.
- **What the scripts print is theirs.** Relay it unchanged; do not restyle it or wrap it in a card.

## Machine-read lines

These lines are matched by the runner and by the session that dispatched the phase. Print them bare: exactly these words, at the start of their own line, with no emoji, no box, no bullet, no bold and no code fence, and nothing after them on the line except what is shown.

| Line | Printed by | Rule |
| --- | --- | --- |
| `BLOCKED: <what is needed>` | Staff SWE | on the last line |
| the PR URL | Staff SWE | alone on the last line; nothing is printed after it |
| `QA PASSED` | Staff QA Tester | on its own line |
| `BACK TO ENGINEERING: <bugs>` | Staff QA Tester | on its own line |

Nothing decorative ever follows one of these lines in the same message: no card, no share card.

## Order of a run (run mode, in a chat)
1. Title line and header card. Once.
2. For each ticket: the pipeline strip once, then one line per phase transition.
3. The board summary: every card moved and every PR opened.
4. The ending: next steps, the plain sentence, the share card.

## Header

The title line is free-flowing text, the only place the topic emoji is used:

> 🚦 **agent-loops**

Then the card, in one fenced block. Keep the card 62 columns wide; pad each row so the right edge lines up.

```text
╭────────────────────────────────────────────────────────────╮
│ agent-loops                                    agent-loops │
│ target  <board> · <owner>/<repo>                           │
│ mode    opens PRs and moves cards; never merges or deploys │
│ note    the ticket, the PR and the board are the memory    │
╰────────────────────────────────────────────────────────────╯
```

## Pipeline strip

When a ticket is picked up, print the strip once, in a fenced block: the ticket and its title, then the four phases and Done. `■` marks a phase that is finished or under way, `□` one that is not. TPM, SWE, Reviewer and QA stand for Staff TPM, Staff SWE, Principal SWE (Reviewer) and Staff QA Tester. Print it again only if QA sends the ticket back to engineering.

```text
<ticket>  <title>
TPM ■───> SWE ■───> Reviewer □───> QA □───> Done □
```

## Progress

One line per phase transition, on its own, in a code span or a one-line fenced block, when the phase is dispatched. When a phase returns, relay its link as plain text on the next line. Tickets running in parallel each get their own lines, with the ticket first so they can be told apart.

```text
[■□□□] 1/4  <ticket> TPM: sweeping the board, writing the ticket
[■■□□] 2/4  <ticket> SWE: building from the ticket, tests first
[■■■□] 3/4  <ticket> Reviewer: reading the diff against the ticket
[■■■■] 4/4  <ticket> QA: exercising the running change
```

A ticket that stops is reported in plain words on its own line, with the reason unchanged: `<ticket> is Blocked: <what is needed>` or `<ticket> went back to engineering: <bugs>`. A question for the user is plain text on its own lines, never in a card.

## Board summary

At the end, one fenced table: every card that moved and every PR opened. `Moved to` uses the board's own column names. Then the totals, and why the run stopped, as plain lines in the same block.

```text
Ticket  Title                     Moved to     PR    Note
────────────────────────────────────────────────────────────────────────
<ticket><title>                   <column>     <pr>  <note>
────────────────────────────────────────────────────────────────────────
Done <n> · Blocked <n> · In Progress <n> · PRs opened <n>
```

## Ending

After the board summary, in this order:

1. **Next steps**: at most three numbered actions for the person: what to merge, what to answer, what to unblock.
2. **One plain sentence** with the whole result: `agent-loops on <board> for <repo>: <n> tickets to Done, <n> Blocked, <n> PRs opened; stopped because <reason>.` When every ticket that was picked up reached Done, start it with `All <n> tickets reached Done; merging is yours.` Done is the board column, not production: the loop does not merge or deploy, and the line must not suggest it did.
3. **The share card** (see Share card).

## Share card

After the plain sentence, print this card for pasting into a chat or a ticket. Same 62 columns as the header card.

```text
╭────────────────────────────────────────────────────────────╮
│ agent-loops                                         <date> │
│ target  <board> · <owner>/<repo>                           │
│ Done <n> · Blocked <n> · PRs opened <n>                    │
│ top     <what needs the person, or "nothing waiting">      │
│ the loop never merges; that is yours                       │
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
