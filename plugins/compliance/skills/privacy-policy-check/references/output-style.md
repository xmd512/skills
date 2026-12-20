# Output style: privacy-policy-check

How this review prints in a terminal chat. Output is append-only text: nothing is redrawn and nothing is coloured. Everything drawn goes in a fenced code block and fits 72 columns. Styling never replaces or hides a required element of the report (the notice, evidence, the severity word, the could-not-verify list), and the report is never padded.

## Order of a run
1. Title line, header card and Tally's greeting. Once.
2. One progress line before each step.
3. Optionally, once: Tally at the first blocker.
4. The report: notice, findings by area, could not verify, scoreboard.
5. The ending: Tally (or the stamp), the verdict, next steps, the plain sentence, the share card.

## Header

The title line is free-flowing text, the only place the topic emoji is used:

> 🔒 **privacy-policy-check** · compliance

Then one fenced block: the card, a blank line, and Tally with one greeting from the list below. Keep the card 62 columns wide; pad each row with spaces so the right edge lines up, and shorten a long target with `...`.

```text
╭────────────────────────────────────────────────────────────╮
│ privacy-policy-check                      Tally, Inspector │
│ target  <repo> @ <branch> (<commit>), or the policy URL    │
│ mode    read-only: reports, edits nothing                  │
│ note    checklist review, not legal advice                 │
╰────────────────────────────────────────────────────────────╯

  n___n      ╭──────────────────────────────╮
 ( o o )     │ Policy first, then the code. │
 (  v  )-O   ╰──────────────────────────────╯
  |===|
  "   "
```

## Progress

Before each step, print its line on its own, in a code span or a one-line fenced block. One line per step, in order, never repeated; say nothing else between steps unless you need to ask the user something. You may make the text more specific to what you are reading (a file name, a vendor), in the present tense.

```text
[■□□□□□□] 1/7  Finding the policy and its date
[■■□□□□□] 2/7  Settling which services the policy covers
[■■■□□□□] 3/7  Listing what the code collects, stores and sends
[■■■■□□□] 4/7  Collecting privacy statements outside the policy
[■■■■■□□] 5/7  Comparing listed vendors with loaded scripts
[■■■■■■□] 6/7  Walking the rest of the checklist
[■■■■■■■] 7/7  Writing the report
```

## Severity marks

| Styled | ASCII | Use |
| --- | --- | --- |
| `🛑 blocker` | `x blocker` | finding |
| `⚠️ should fix` | `! should fix` | finding |
| `👀 worth a look` | `o worth a look` | finding |
| `❓ could not verify` | `? could not verify` | the could-not-verify list |
| `✅ clear` | `* clear` | verdict only: nothing found in what could be read |

The mark is always followed by its word. Emoji go only at the start of a free-flowing line, one per line, never inside a fenced block; inside the scoreboard and the share card use the ASCII marks.

## Findings

After the notice, group findings by area. Areas with the most severe finding come first; inside an area, most severe first. The area heading is a thin rule; findings are free-flowing text so long paths can wrap:

> ─── <Area> ───
>
> 🛑 **blocker** · <short title>
> - Where: `path/to/file:line` · `other/file:line`
> - Why it matters: <one line>
> - Suggested fix: <the smallest change that closes it>

Then the could-not-verify list, one line each (what, and who or what can answer it):

> ❓ **could not verify**
> - <what>: <who or what can answer it>

## Scoreboard

One row per area, in this order, in one fenced block. Counts are right-aligned; zero is `.`. The bar has `█` per finding and `░` per item that could not be verified, at most five cells, then `+`. Status is `ok`, `findings`, `could not verify` or `not applicable`. An area name longer than 34 characters takes a line of its own, with its counts on the next line.

```text
x blocker   ! should fix   o worth a look   ? could not verify
────────────────────────────────────────────────────────────────────────
Area                                x  !  o  ?  Bar     Status
Scope                               .  .  .  .          <status>
Data collected                      .  .  .  .          <status>
Vendors and third parties           .  .  .  .          <status>
Cookies and storage                 .  .  .  .          <status>
Retention                           .  .  .  .          <status>
Legal basis                         .  .  .  .          <status>
Rights and contact                  .  .  .  .          <status>
Effective date                      .  .  .  .          <status>
Children's data                     .  .  .  .          <status>
International transfers             .  .  .  .          <status>
Security and other promises         .  .  .  .          <status>
────────────────────────────────────────────────────────────────────────
Total                               .  .  .  .
```

## Ending

After the scoreboard, in this order:

1. **Tally and the verdict mood**, in a fenced block: a reaction from the list below on the first bubble line and the sign-off on the second. Expression: alert if there is a blocker, steady if there are findings but no blocker. If there is no blocker and no should-fix item, print the stamp instead (see Stamp).

```text
  n___n      ╭──────────────────────────────────╮
 ( O O )     │ <n> blockers. Start with <file>. │
 (  v  )-O   │ Evidence or nothing.             │
  |===|      ╰──────────────────────────────────╯
  "   "
```

2. **Verdict**, one free-flowing line. Pick the first that applies, and add `<k> could not be verified.` when there are any:
   - 🛑 **blocker**: <n> to fix first, plus <m> other findings.
   - ⚠️ **should fix**: <n> findings, none blocking.
   - 👀 **worth a look**: <n> items, nothing to fix.
   - ✅ **clear**: nothing found in what could be read.

   The verdict describes this checklist run. It never says the project complies with anything.
3. **Next steps**: at most three numbered actions, most important first, each naming a file or a person.
4. **One plain sentence** with the whole result, for screen readers and copy-paste: `privacy-policy-check on <target>: <n> blocker, <n> should fix, <n> worth a look, <n> could not verify. Checklist review, not legal advice.`
5. **The share card** (see Share card).

## Bubble lines

Pick one line per moment so runs vary. Fill a slot only with a real value from this run.

Greeting (start):
- `Policy first, then the code.`
- `Checking the policy against the code.`
- `Reading what you say, then what you do.`

First blocker (optional, once, alert):
- `<file> contradicts the policy.`
- `<vendor> loads; the policy says none.`
- `That is a blocker. Writing it down.`

Ending with a blocker (alert):
- `<n> blockers. Start with <file>.`
- `Blockers first; the rest can wait.`

Ending with findings but no blocker (steady):
- `<n> to fix, none blocking.`
- `A short list: <n> items.`

Sign-off (always the last bubble line, or the line under the stamp):
- `Evidence or nothing.`

Rare line (see Tally):
- `I read privacy policies for fun. Mostly.`

## Stamp

When the run ends with no blocker and no should-fix item, print this instead of Tally's end pose, with today's date, then the sign-off as a plain line: `Tally: "Evidence or nothing."`. The stamp describes the run; it is not a statement that anything complies.

```text
 .-~-~-~-~-~-~-~-~-~-~-~-~-~.
 |      NOTHING TO FIX      |
 |  in what could be read   |
 |     checklist review     |
 |          <date>          |
 '-~-~-~-~-~-~-~-~-~-~-~-~-~'
```

## Share card

After the plain sentence, when there is at least one finding or a stamp, print this card for pasting into a pull request, an issue or a chat. Same 62 columns as the header card; shorten the top finding to fit. On a clean run the `top` row reads `nothing to fix in what could be read`.

```text
╭────────────────────────────────────────────────────────────╮
│ privacy-policy-check                                <date> │
│ target  <target>                                           │
│ x <n> blocker  ! <n> should fix  o <n> worth a look        │
│ ? <n> could not verify                                     │
│ top     <title of the most severe finding>                 │
│ checklist review, not legal advice · checked by Tally      │
╰────────────────────────────────────────────────────────────╯
```

## Tally

Tally is this plugin's character: a mole with a magnifier. Title: Inspector. Reads the policy, then the code, and believes the code. Plain ASCII, five lines, three expressions that differ only in the eyes:

```text
steady          alert           pleased
  n___n           n___n           n___n
 ( o o )         ( O O )         ( ^ ^ )
 (  v  )-O       (  v  )-O       (  v  )-O
  |===|           |===|           |===|
  "   "           "   "           "   "
```

- **steady**: the start, and an ending with findings but no blocker.
- **alert**: a blocker, mid-run or at the end.
- **pleased**: an ending with nothing to fix, when the stamp is not used, and the rare line.
- **Sign-off**, the same on every run: `Evidence or nothing.`
- **Rare line**, at your discretion on roughly one run in ten, and never on a run where something failed, is blocked or waits on the user: `I read privacy policies for fun. Mostly.`

Tally appears at most three times in a run. The speech bubble is a rounded box sized to its text, one or two lines, each at most 40 characters after the slots are filled. Fill slots (`<n>`, `<file>`) only with real values from this run (a file by its base name, so the line still fits); never invent a number. A bubble never holds a fact that is not also in the report. The wit belongs to Tally: never at the user's expense, never about a real person's data, never making light of a blocker or a failure. If in doubt, leave the bubble out.

## Plain output and ASCII fallback

- **The user asks for plain, quiet or json-like output:** print no card, no character, no stamp, no share card, no progress lines and no emoji. Keep every required element, as plain text.
- **Box characters will not render** (or the user asks for ASCII): keep the layout and swap the characters:

| Styled | ASCII |
| --- | --- |
| `╭ ╮ ╰ ╯` | `+` |
| `─` | `-` |
| `│` | `\|` |
| `■` `█` | `#` |
| `□` `░` | `.` |
| any emoji | dropped; severity uses the ASCII mark and the word |
