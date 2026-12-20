# Output style: pr-review

How `/pr-review` prints in a terminal chat. Output is append-only text: nothing is redrawn and nothing is coloured. Everything drawn goes in a fenced code block and fits 72 columns. Styling never replaces or hides a required element (the plan, each gate result, every question for the user, the final table and what was not verified), and output is never padded.

This command merges pull requests, so **clarity beats charm**. Stamp appears only at the start and at the end, never between. Nothing that decides a merge is ever decorated.

## Order of a run
1. Title line, header card and Stamp's greeting. Once.
2. The merge plan, as a table. Then the confirmation question, if one is due.
3. For each pull request: one line per phase, the gate block, and a question block when the user must decide.
4. The final table and what was not verified.
5. The ending: Stamp (or the stamp), the plain sentence, the share card.

## Plain zones

These are never styled: no emoji, no character, no bubble, no joke, nothing added before or after.
- **Gate results** and **questions for the user** (see Gate and questions).
- **Anything posted to GitHub**: the summary comment, replies, `Fixed in <sha>`. Write them as plain markdown, exactly as SKILL.md says.
- **Commands and their output**, and the JSON written for the gate script.
- **A refusal** by the harness or GitHub, and a rate-limit stop: say it in plain words.

## Header

The title line is free-flowing text, the only place the topic emoji is used:

> 🔀 **pr-review**

Then one fenced block: the card, a blank line, and Stamp with one greeting. The mode row says what this run may do: `merges what passes the gate`, `--no-merge: review and fix only` or `--dry-run: plan only`.

```text
╭────────────────────────────────────────────────────────────╮
│ /pr-review                                 Stamp, Reviewer │
│ target  <owner>/<repo> · <n> open pull requests            │
│ mode    merges what passes the gate                        │
│ note    merging can deploy; the gate decides every merge   │
╰────────────────────────────────────────────────────────────╯

  ,___,      ╭──────────────────────────────────────╮
 (-o-o-)     │ <n> open. Order first, then reviews. │
 (  ~  )     ╰──────────────────────────────────────╯
 /|[v]|\
  d   b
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

The gate result is printed for every pull request that reaches the gate, as its own fenced block between two rules of `=`, in capitals, with the reason from the gate script. It is never inside a bubble, never beside Stamp, and no emoji is added to it.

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

1. **Stamp**, in a fenced block: a reaction on the first bubble line and the sign-off on the second. Alert if anything failed or needs the user, steady otherwise. If every pull request in the plan merged, print the stamp instead (see Stamp).

```text
  ,___,      ╭──────────────────────────────╮
 (-O-O-)     │ <n> merged. <n> wait on you. │
 (  ~  )     │ Read twice, merged once.     │
 /|[v]|\     ╰──────────────────────────────╯
  d   b
```

2. **One plain sentence** with the whole result: `pr-review on <owner>/<repo>: <n> merged, <n> need you, <n> failed; not verified: <what>.`
3. **The share card** (see Share card).

## Bubble lines

Pick one line per moment so runs vary. Fill a slot only with a real value from this run.

Greeting (start):
- `<n> open. Order first, then reviews.`
- `One pull request. I will read all of it.`
- `Plan first. The gate decides the rest.`

Ending with a question or a failure (alert):
- `<n> merged. <n> wait on you.`
- `#<n> needs your answer. See above.`
- `<n> did not pass the gate.`

Ending after --no-merge or --dry-run (steady):
- `Reviewed <n>. Merging is yours.`
- `The plan is above. Nothing was touched.`

Sign-off (always the last bubble line, or the line under the stamp):
- `Read twice, merged once.`

Rare line (see Stamp):
- `I read the whole diff. Someone has to.`

Stamp has no mid-run moment in this skill.

## Stamp

When every pull request in the plan merged, print this instead of Stamp's end pose, with the real counts and today's date, then the sign-off as a plain line: `Stamp: "Read twice, merged once."`. Never print it after `--no-merge` or `--dry-run`, or when anything is still open.

```text
 .-~-~-~-~-~-~-~-~-~-~-~-~-~.
 |        ALL MERGED        |
 | <n> of <n> pull requests |
 |every one passed the gate |
 |          <date>          |
 '-~-~-~-~-~-~-~-~-~-~-~-~-~'
```

## Share card

After the plain sentence, print this card for pasting into a chat or an issue. Same 62 columns as the header card.

```text
╭────────────────────────────────────────────────────────────╮
│ /pr-review                                          <date> │
│ target  <owner>/<repo>                                     │
│ merged <n> · needs you <n> · failed <n>                    │
│ top     <the first open question, or "nothing open">       │
│ gate: review, threads, checks, tests · checked by Stamp    │
╰────────────────────────────────────────────────────────────╯
```

## Stamp

Stamp is this plugin's character: a reviewer in spectacles with a checklist. Title: Reviewer. Reads the whole diff, and will mention that it did. Plain ASCII, five lines, three expressions that differ only in the eyes:

```text
steady          alert           pleased
  ,___,           ,___,           ,___,
 (-o-o-)         (-O-O-)         (-^-^-)
 (  ~  )         (  ~  )         (  ~  )
 /|[v]|\         /|[v]|\         /|[v]|\
  d   b           d   b           d   b
```

- **steady**: the start, and an ending after --no-merge or --dry-run.
- **alert**: an ending where something failed or waits on the user.
- **pleased**: the rare line.
- **Sign-off**, the same on every run: `Read twice, merged once.`
- **Rare line**, at your discretion on roughly one run in ten, and never on a run where something failed, is blocked or waits on the user: `I read the whole diff. Someone has to.`

Stamp appears at most three times in a run, and in this skill only twice: at the start and at the end. The speech bubble is a rounded box sized to its text, one or two lines, each at most 40 characters after the slots are filled. Fill slots (`<n>`, `<file>`) only with real values from this run (a file by its base name, so the line still fits); never invent a number. A bubble never holds a fact that is not also in the report. The wit belongs to Stamp: never at the user's expense, never about a real person's data, never making light of a blocker or a failure. If in doubt, leave the bubble out.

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
