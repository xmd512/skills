# Output style: pr-review

How `/pr-review` prints in a terminal chat. Output is append-only text: nothing is redrawn and nothing is coloured. There are no closed boxes; anything aligned goes in a fenced code block. Styling never replaces or hides a required element (the plan, each gate result, every question for the user, the final table and what was not verified), and output is never padded.

This command merges pull requests, so **clarity comes first**. Nothing that decides a merge is ever decorated.

## Order of a run
1. Header. Once.
2. The merge plan, as a table. Then the confirmation question, if one is due.
3. For each pull request: one line per finished phase, the gate block, and a question block when the user must decide.
4. The final table and what was not verified.
5. The card. Once.
6. The `Next:` line, last.

## Plain zones

These are never styled: no mark, no emoji, no joke, nothing added before or after.
- **Gate results** and **questions for the user** (see Gate and questions).
- **Anything posted to GitHub**: the summary comment, replies, `Fixed in <sha>`. Write them as plain markdown, exactly as SKILL.md says.
- **Commands and their output**, and the JSON written for the gate script.
- **A refusal** by the harness or GitHub, and a rate-limit stop: say it in plain words.

## Header

One fenced block, at most 64 columns: a rule line with the skill name set into it, then the label rows. Labels are right-aligned in six columns after a two-column gutter. No title line and no emoji. The mode row says what this run may do: `merges what passes the gate`, `--no-merge: review and fix only` or `--dry-run: plan only`.

```text
── pr-review ───────────────────────────────────────────────────
  target  <owner>/<repo> · <n> open pull requests
    mode  merges what passes the gate
    note  merging can deploy; the gate decides every merge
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

One line per phase of each pull request, printed when the phase finishes or a parallel reviewer reports back, on its own, in a code span: a mark, `n/4`, two spaces, the pull request, then what was done in the past tense with real counts. A second review round repeats the first two lines with `round 2 of 2`.

```text
✓ 1/4  #<pr> reviewed, round <n> of 2 (<n> findings)
✓ 2/4  #<pr> fixed (<n> findings in <sha>, <n> tests added)
✓ 3/4  #<pr> passed the gate
✓ 4/4  #<pr> merged at <sha>, branch deleted (<n> of <n> in the plan)
```

- `✓` when the phase did its job.
- `? 1/4  #<pr> reviewed, round <n> of 2 (<n> findings, 1 could not verify without you)` when a finding needs the user. The question block follows.
- `x 3/4  #<pr> stopped at the gate (1 blocker)` when the gate says MAY NOT MERGE. The gate block comes first and carries the reason.

## Gate and questions

The gate result is printed for every pull request that reaches the gate, as its own fenced block between two rules of `=`, in capitals, with the reason from the gate script. It is never inside a card or a table, and no emoji or mark is added to it.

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

A question for the user uses the same block. The confirmation before a run with no URL stops the run until it is answered. A finding that needs their judgement does not: that PR stays unmerged, the run carries on with the PRs that do not depend on it, and the question is repeated in the final table:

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

## Marks

The result words are this skill's own and stay exactly as written. On a progress line and in the card they map to the shared marks:

| Result | Mark |
| --- | --- |
| failed | `x blocker` |
| needs you | `? could not verify` (it needs a person) |
| merged | `* clear` |

A mark is always followed by its word (a count may sit between them). Inside a fenced block or a code span use the ASCII forms; this skill uses these three. The emoji forms go only at the start of a free-flowing line. No other emoji.

## Card

After the final table, on every run, one fenced block: at most 60 columns and 12 rows, ASCII marks only. It is the summary and the part that is safe to paste elsewhere.

```text
── pr-review ───────────────────────────────────── <date> ──
pr-review on <repo>: <n> merged, <n> needs you, <n> failed
     PRs  <n> planned: <n> merged, <n> needs you, <n> failed
   marks  x <n> blocker  ? <n> could not verify  * <n> clear
     run  * * *
    time  <duration>
── pr-review ────────────────────────────── safe to share ──
```

- **Line 1**, complete in words: the skill, the repository's short name (never the owner), and the counts by result. After `--no-merge` or `--dry-run` it reads `<n> reviewed, nothing merged` or `<n> planned, nothing touched`.
- **`PRs`:** the same counts, with the size of the plan.
- **`marks`:** the pull requests counted by mark.
- **`run`:** one mark per pull request, in merge order.
- **`time`:** how long the run took, if you know; leave the row out otherwise.

**Allow-list.** The card is made to be pasted into a pull request, an issue or a chat, so it holds only: counts, durations, outcome words, marks, the result words, the repository's short name and the date. Never a path, a file name, a URL, an owner or organisation, a username, a branch, a commit, a vendor name, the title of a finding, or any cost or token figure. If a value is not on the list, it stays in the report above the card. Pull request titles, numbers of other repositories, SHAs and questions stay in the final table.

## Ending

The very last line starts with `Next:` and is one concrete action, the first that applies:

- a question is open: `Next: answer the question on #<n>, then run /pr-review again`
- a pull request failed: `Next: <the fix for #<n>>, then run /pr-review again`
- everything merged: `Next: nothing open; every pull request passed the gate`. Never after `--no-merge` or `--dry-run`, or when anything is still open.

At most two other steps may come before it, as plain lines under `Also:`.

## Plain output and ASCII fallback

- **The user asks for plain, quiet or json-like output:** print no header, no progress lines and no emoji. Keep every required element of the report, as plain text. The card collapses to its first line, and the `Next:` line is still the last line.
- **Rule characters will not render** (or the user asks for ASCII): keep the layout and swap the characters:

| Styled | ASCII |
| --- | --- |
| `─` | `-` |
| `✓` | `ok` |
| any emoji | dropped; use the ASCII mark and its word |
