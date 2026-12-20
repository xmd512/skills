# Output style: pr-review

How `/pr-review` prints in a terminal chat. Output is append-only text: nothing is redrawn and nothing is coloured. Everything drawn goes in a fenced code block and fits 72 columns. Styling never replaces or hides a required element (the plan, each gate result, every question for the user, the final table and what was not verified), and output is never padded.

This command merges pull requests, so **clarity comes first**. Nothing that decides a merge is ever decorated.

## Order of a run
1. Title line and header card. Once.
2. The merge plan, as a table. Then the confirmation question, if one is due.
3. For each pull request: one line per phase, the gate block, and a question block when the user must decide.
4. The final table and what was not verified.
5. The ending: the plain sentence, the share card.

## Plain zones

These are never styled: no emoji, no card, no joke, nothing added before or after.
- **Gate results** and **questions for the user** (see Gate and questions).
- **Anything posted to GitHub**: the summary comment, replies, `Fixed in <sha>`. Write them as plain markdown, exactly as SKILL.md says.
- **Commands and their output**, and the JSON written for the gate script.
- **A refusal** by the harness or GitHub, and a rate-limit stop: say it in plain words.

## Header

The title line is free-flowing text, the only place the topic emoji is used:

> 🔀 **pr-review**

Then the card, in one fenced block. The mode row says what this run may do: `merges what passes the gate`, `--no-merge: review and fix only` or `--dry-run: plan only`.

```text
╭────────────────────────────────────────────────────────────╮
│ /pr-review                                       pr-review │
│ target  <owner>/<repo> · <n> open pull requests            │
│ mode    merges what passes the gate                        │
│ note    merging can deploy; the gate decides every merge   │
╰────────────────────────────────────────────────────────────╯
```

## Merge plan

One fenced table, in merge order, before anything is touched. Status is `ready`, `stacked on #<n>`, `blocked: <reason>`, `comment only` (someone else's pull request or a fork) or `added: #<n> is stacked on it`. Under the table, in plain lines: expected conflicts, and whether merging deploys anything. Shorten a long title with `...`; never shorten a number or a reason.

```text
Ord  PR     Title                         Closes   Status
────────────────────────────────────────────────────────────────────────
1    #<n>   <title>                       #<n>     <status>
2    #<n>   <title>                       -        <status>
```

## Progress

One line per phase of each pull request, on its own, in a code span or a one-line fenced block. Print it when the phase starts, or when a parallel reviewer reports back. A second review round repeats the first two lines with `round 2/2`.

```text
[■□□□] 1/4  #<pr> review round <n>/2: <n> findings
[■■□□] 2/4  #<pr> fixes: <n> fixed in <sha>, tests added
[■■■□] 3/4  #<pr> gate
[■■■■] 4/4  #<pr> merge: merged at <sha>, branch deleted
```

## Gate and questions

The gate result is printed for every pull request that reaches the gate, as its own fenced block between two rules of `=`, in capitals, with the reason from the gate script. It is never inside a card or a table, and no emoji is added to it.

```text
================================================================
GATE  #<n>  MAY MERGE  (reviewed <sha>)
================================================================
```

```text
================================================================
GATE  #<n>  MAY NOT MERGE
reason: <the gate script's reason, unchanged>
================================================================
```

A question for the user (the confirmation before a run with no URL, or a finding that needs their judgement) uses the same block, and the run waits for the answer:

```text
================================================================
QUESTION FOR YOU  #<n>
<the exact question>
After you answer: <what happens next>
================================================================
```

## Final table

One fenced table: every pull request, with `merged`, `needs you` or `failed`. A `needs you` row carries the exact question; if it does not fit, put it on the next line, indented, in full. Then the totals and what was not verified, as plain lines in the same block.

```text
PR    Title                 Result     Detail
────────────────────────────────────────────────────────────────────────
#<n>  <title>               merged     <sha>, branch deleted
#<n>  <title>               needs you  <the exact question>
#<n>  <title>               failed     <why it did not pass>
────────────────────────────────────────────────────────────────────────
merged <n> · needs you <n> · failed <n>
Not verified: <what was not verified, or "nothing">
```

## Ending

After the final table, in this order:

1. **One plain sentence** with the whole result: `pr-review on <owner>/<repo>: <n> merged, <n> need you, <n> failed; not verified: <what>.` When every pull request in the plan merged, start it with `All <n> pull requests merged; every one passed the gate.` Never after `--no-merge` or `--dry-run`, or when anything is still open.
2. **The share card** (see Share card).

## Share card

After the plain sentence, print this card for pasting into a chat or an issue. Same 62 columns as the header card.

```text
╭────────────────────────────────────────────────────────────╮
│ /pr-review                                          <date> │
│ target  <owner>/<repo>                                     │
│ merged <n> · needs you <n> · failed <n>                    │
│ top     <the first open question, or "nothing open">       │
│ gate: review, threads, checks, tests                       │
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
