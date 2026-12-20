# Terminal output style

How every skill in this repo prints in a terminal chat. This file is the canonical guide. Each skill also ships its own `references/output-style.md` with the templates filled in for its real steps, because a plugin is installed on its own and a skill reads only its own folder. `scripts/test/terminal-style.test.mjs` keeps the two in step.

A skill is instructions an agent follows, so its interface is the text the agent prints. That text is rendered as markdown, it is monospace only inside code, and it cannot be redrawn or coloured reliably. The style is designed for those limits.

## Principles
1. **Append-only.** Nothing is redrawn. No spinners, no colour, no cursor movement.
2. **72 columns.** Every drawn line fits 72 columns. Anything that must stay aligned (cards, bubbles, tables, bars, characters) goes in a fenced code block.
3. **Required elements come first.** Styling never replaces or hides something a skill must print: evidence, severity words, exact figures, a question for the user, a notice. A bubble or a stamp never holds a fact that is not also in the report.
4. **Machine-read and safety-relevant lines stay bare.** Anything a script, a test or another agent parses, and any confirmation question, gate result or warning, is printed on its own line with no emoji, box, character or joke.
5. **Once is enough.** A character appears at most three times in a run. Output is never padded to look bigger. Decoration (card, character, stamp, progress lines) stays under about 35 lines a run.
6. **Plain on request.** "Plain", "quiet" or "json-like" output drops all of it.

## The silhouette

Every run has the same shape, so it is recognisable as part of the pack:

1. **Title line**, free-flowing: the skill's one topic emoji, the skill name in bold, the plugin name.
2. **Header card**, once: a rounded box, 62 columns wide, with the skill name, the character's name and title, the target, the mode and the standing note. The plugin's character stands under it with a one-line greeting that says what it is about to do.
3. **Progress**, one line before each step: a bar with one cell per step, the counter, and a present-tense line that names what is being read.
4. **The body**, shaped by the skill: findings, a spend table, a merge plan, a pipeline.
5. **A scoreboard** in a fenced block: counts, small bars, totals.
6. **The ending**: the character with a reaction and its sign-off (or the stamp on a clean run), a one-line verdict, at most three numbered next steps, one plain sentence that carries the whole result for screen readers and copy-paste, and the share card.

```text
╭────────────────────────────────────────────────────────────╮
│ <skill-name>                          <Character>, <Title> │
│ target  <repo> @ <branch> (<commit>), a URL or a file      │
│ mode    <read-only, or what it may change>                 │
│ note    <the skill's standing note>                        │
╰────────────────────────────────────────────────────────────╯

  n___n      ╭───────────────────────────╮
 ( o o )     │ <what I am about to read> │
 (  v  )-O   ╰───────────────────────────╯
  |===|
  "   "
```

Progress lines are printed one at a time, each in a code span or a one-line fenced block, never batched and never repeated:

```text
[■□□□□] 1/5  <what is being read in step 1>
[■■□□□] 2/5  <what is being read in step 2>
[■■■□□] 3/5  <what is being read in step 3>
```

## Severity set

One set for every skill. The mark is always followed by its word; a mark alone is never used.

| Styled | ASCII | Meaning |
| --- | --- | --- |
| `🛑 blocker` | `x blocker` | must be fixed first |
| `⚠️ should fix` | `! should fix` | a real gap with a clear fix |
| `👀 worth a look` | `o worth a look` | a judgement call |
| `❓ could not verify` | `? could not verify` | needs a dashboard, a document or a person |
| `✅ clear` | `* clear` | nothing found in what could be read; never a claim of compliance |

Skills with their own status words (PASS, WARN, FAIL, NOT CHECKED; merged, needs you, failed) keep those words exactly and may put one emoji in front of them on a free-flowing line.

## Emoji
- Emoji are two columns wide and vary by terminal, so they are **never inside a fenced block**: not in a card, a bubble, a table, a bar or beside a character. Inside fenced blocks, severity uses the ASCII marks with a legend line.
- They go only at the start of a free-flowing line: the title, a finding, the verdict.
- At most one emoji on a line. Each skill has one topic emoji, used once, in its title line.
- Only widely supported emoji: no joined sequences, no skin tones, no flags.

## Bars and tables
- Progress bar: `■` done, `□` to do, one cell per step.
- Scoreboard bar: `█` per finding and `░` per item that could not be verified, at most five cells, then `+`.
- Zero is printed as `.` in a count column so the non-zero cells stand out.
- A spend or share bar is proportional to the exact figure printed beside it. The figure is authoritative: bars never round, restyle or replace a number.

## The crew

One family, one character per plugin. Each is original, plain ASCII punctuation so it survives any font, five lines tall, and has three expressions that differ only in the eyes: **steady**, **alert** and **pleased**. Each has a job title, a one-line bio, a fixed sign-off and one rare line.

### Tally
- **Title:** Inspector
- **Works in:** `compliance`
- **Looks like:** a mole with a magnifier
- **Bio:** Reads the policy, then the code, and believes the code.
- **Sign-off:** `Evidence or nothing.`
- **Rare line:** `I read privacy policies for fun. Mostly.`

```text
steady          alert           pleased
  n___n           n___n           n___n
 ( o o )         ( O O )         ( ^ ^ )
 (  v  )-O       (  v  )-O       (  v  )-O
  |===|           |===|           |===|
  "   "           "   "           "   "
```

### Usher
- **Title:** Front of house
- **Works in:** `agent-a11y`
- **Looks like:** a guide with a signpost
- **Bio:** Shows agents to the right door, then checks that it opens.
- **Sign-off:** `This way, please.`
- **Rare line:** `Robots read the fine print too.`

```text
steady          alert           pleased
   _*_             _*_             _*_
 ( o o )         ( O O )         ( ^ ^ )
 (  w  )_|>      (  w  )_|>      (  w  )_|>
  |   |           |   |           |   |
  "   "           "   "           "   "
```

### Ledger
- **Title:** Bookkeeper
- **Works in:** `spend-review`
- **Looks like:** a bean counter in a visor
- **Bio:** Counts to the cent and distrusts round numbers.
- **Sign-off:** `To the cent, or not at all.`
- **Rare line:** `I round nothing. It is a lifestyle.`

```text
steady          alert           pleased
 .-===-.         .-===-.         .-===-.
 ( o o )         ( O O )         ( ^ ^ )
 (  u  )         (  u  )         (  u  )
 |[$$$]|         |[$$$]|         |[$$$]|
  U   U           U   U           U   U
```

### Stamp
- **Title:** Reviewer
- **Works in:** `pr-review`
- **Looks like:** a reviewer in spectacles with a checklist
- **Bio:** Reads the whole diff, and will mention that it did.
- **Sign-off:** `Read twice, merged once.`
- **Rare line:** `I read the whole diff. Someone has to.`

```text
steady          alert           pleased
  ,___,           ,___,           ,___,
 (-o-o-)         (-O-O-)         (-^-^-)
 (  ~  )         (  ~  )         (  ~  )
 /|[v]|\         /|[v]|\         /|[v]|\
  d   b           d   b           d   b
```

### Relay
- **Title:** Dispatcher
- **Works in:** `agent-loops`
- **Looks like:** a dispatcher in a cap with a signal flag
- **Bio:** Keeps tickets moving and always knows whose turn it is.
- **Sign-off:** `Next ticket, please.`
- **Rare line:** `Four phases, no shortcuts. I checked.`

```text
steady          alert           pleased
  _===_           _===_           _===_
 ( o o ) |>      ( O O ) |>      ( ^ ^ ) |>
 (  -  )/        (  -  )/        (  -  )/
  |:::|           |:::|           |:::|
  ^   ^           ^   ^           ^   ^
```

## How a character is used
- **At most three times a run:** at the start under the header card (steady), optionally once mid-run at the first blocker (alert), and at the end beside the verdict with the mood that fits the result. `pr-review` uses only the start and the end.
- **Speech bubble:** a rounded box beside the character, sized to its text, one or two lines, each at most 40 characters, at most 44 columns wide.
- **Specific, not cheerful.** A bubble reacts to what was found, with the real count or file name. Each skill lists three or four allowed lines per moment, with slots such as `<n>` and `<file>`. A slot is filled only with a real value from the run; never invent a number.
- **Sign-off.** The same closing line on every run, as the last line of the end bubble or under the stamp. The other lines vary; the sign-off does not.
- **Rare line.** One in-joke about the job, used at the agent's discretion on roughly one run in ten, in place of the end reaction. Never on a run with a blocker or a failure.

## Tone
Dry, competent, a little vain about its work. The wit is in the character: never at the user's expense, never about a real person's data, never making light of a blocker, a failed merge or a legal risk. A question for the user, a gate result and a warning are never inside a bubble. If in doubt, plain.

## The stamp
When a run ends with nothing to fix (for checklist reviews: no blocker and no should-fix item), a small stamp replaces the end pose. It is rare on purpose. At most 7 lines and 30 columns, plain ASCII. Its words describe the run and nothing more: it must not say or imply compliance, certification, clearance or sign-off by anyone.

```text
 .-~-~-~-~-~-~-~-~-~-~-~-~-~.
 |      NOTHING TO FIX      |
 |  in what could be read   |
 |     checklist review     |
 |          <date>          |
 '-~-~-~-~-~-~-~-~-~-~-~-~-~'
```

## The share card
After the scoreboard, a compact card of at most 10 lines to paste into a pull request, an issue or a chat: skill, target, date, the counts, the top finding and `checked by <character>`. No URL and no firm name. It is printed when there is at least one finding or a stamp, and skipped for plain or quiet output.

```text
╭────────────────────────────────────────────────────────────╮
│ <skill-name>                                        <date> │
│ target  <target>                                           │
│ x <n> blocker  ! <n> should fix  o <n> worth a look        │
│ ? <n> could not verify                                     │
│ top     <title of the most severe finding>                 │
│ <standing note> · checked by <character>                   │
╰────────────────────────────────────────────────────────────╯
```

## Plain output and ASCII fallback
- **The user asks for plain, quiet or json-like output:** no card, character, stamp, share card, progress lines or emoji. Every required element is still printed, as plain text.
- **Box characters will not render**, or the user asks for ASCII: keep the layout and swap the characters.

| Styled | ASCII |
| --- | --- |
| `╭ ╮ ╰ ╯` | `+` |
| `─` | `-` |
| `│` | `\|` |
| `■` `█` | `#` |
| `□` `░` | `.` |
| any emoji | dropped; severity uses the ASCII mark and the word |

## Adding the style to a skill
1. Add an `## Output style` section to `SKILL.md`: a few lines that say when each element is printed, what plain output drops, and that styling never replaces a required element. Link `references/output-style.md`.
2. Write `references/output-style.md` with the header card, one progress line per step, the scoreboard, the character with its lines per moment, the stamp, the share card and the fallback table, filled in for that skill.
3. Add the plugin to `STYLED` in `scripts/test/terminal-style.test.mjs` and run `npm run check`.
