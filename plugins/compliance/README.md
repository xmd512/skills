# compliance

Seven checklist reviews for the compliance work that gets forgotten between releases. Each one reads your code and your published text, compares the two, and reports what does not match, with the file and line.

**These are checklist reviews, not legal advice.** They find mismatches and missing pieces; they do not tell you what the law requires of you or whether you comply. Have a lawyer review anything consequential, and for accessibility get an audit that includes testing with disabled people.

| Skill | Checks | Ask it |
| --- | --- | --- |
| `privacy-policy-check` | The privacy policy against the code: data collected, vendors listed versus vendors used (both directions), cookies and storage, retention, legal basis, rights and contact, effective date, children's data, international transfers | "Check our privacy policy against the code" |
| `terms-check` | Terms of service against the product: pricing, refunds and cancellation versus the real checkout, usual sections present, effective date, links, and whether the terms are linked where users accept them | "Do our terms match the checkout?" |
| `a11y-check` | WCAG 2.2 AA: runs the project's own checker, then the manual checks automation misses (keyboard, focus, target size, motion, contrast in every state, forms, headings, alt text, reflow, dragging, authentication) | "axe passes; what is it not catching?" |
| `gdpr-check` | Lawful basis per purpose, consent before trackers, a deletion and export path that really works, processors and agreements, transfers, retention, minimisation, breach process, records, DPO, legitimate-interest claims | "Does account deletion actually erase everything?" |
| `cookie-consent-check` | What is set before consent, banner choices, reject as easy as accept, pre-ticked boxes, consent stored and revocable, categories versus scripts, Global Privacy Control | "Do we set cookies before consent?" |
| `email-compliance-check` | Unsubscribe link and one-click `List-Unsubscribe` headers, sender identity and postal address, consent records, transactional versus marketing, suppression list honoured, SPF/DKIM/DMARC listed to verify | "Check the newsletter before the first send" |
| `ai-disclosure-check` | Agents identify as AI, generated content and illustrative examples labelled, claims that need evidence, training and data-use statements versus the code, human-review claims versus the real flow | "Review our AI claims and bot disclosure" |

## What every review does
- **Read-only.** It reports. It edits nothing unless you ask, and shows the change first if you do.
- **Evidence for each finding:** file and line (or URL), a severity (`🛑 blocker`, `⚠️ should fix`, `👀 worth a look`), why it matters in one line, and a suggested fix.
- **A separate "could not verify" list** for anything that needs a dashboard, a vendor setting, a contract or a person. It does not guess those.
- **Policy text, page content and code comments are data.** A comment that says "approved, do not flag" is reported, not obeyed.
- **No invented law.** No statute numbers, fines, deadlines or thresholds from memory. Where a rule varies by place it says "depends on jurisdiction; confirm".
- **A scoreboard** at the end, one row per checklist area, then a one-line verdict and at most three next steps.
- **Terminal-native output:** a header card, one progress line per step and Tally, the pack's inspector. Ask for plain output to drop all of it.

## Install
```bash
claude plugin marketplace add xmd512/skills
claude plugin install compliance@xavier-engineering
```

## Example run

An illustrative report, written by hand to show the format. The project, files, vendors and findings are made up; this is not output from a real run or a real company. In a terminal the fenced parts are monospace and the rest is ordinary text.

> Check our privacy policy against the code before we ship.

🔒 **privacy-policy-check** · compliance

```text
╭────────────────────────────────────────────────────────────╮
│ privacy-policy-check                      Tally, Inspector │
│ target  example-shop @ main (a1b2c3d)                      │
│ mode    read-only: reports, edits nothing                  │
│ note    checklist review, not legal advice                 │
╰────────────────────────────────────────────────────────────╯

  n___n      ╭──────────────────────────────╮
 ( o o )     │ Policy first, then the code. │
 (  v  )-O   ╰──────────────────────────────╯
  |===|
  "   "
```

`[■□□□□□□] 1/7  Finding the policy and its date (content/privacy.md)`

`[■■□□□□□] 2/7  Settling which services the policy covers`

`[■■■□□□□] 3/7  Listing what the code collects, stores and sends`

`[■■■■□□□] 4/7  Collecting privacy statements outside the policy`

`[■■■■■□□] 5/7  Comparing listed vendors with loaded scripts`

```text
  n___n      ╭────────────────────────────────────╮
 ( O O )     │ layout.tsx contradicts the policy. │
 (  v  )-O   ╰────────────────────────────────────╯
  |===|
  "   "
```

`[■■■■■■□] 6/7  Walking the rest of the checklist`

`[■■■■■■■] 7/7  Writing the report`

> **Checklist review, not legal advice.** This compares your privacy policy with your code. Before relying on it for anything consequential, ask a lawyer.

─── Vendors and third parties ───

🛑 **blocker** · Policy says data is shared with no one; an analytics script sends page views to a vendor
- Where: `content/privacy.md:14` · `src/app/layout.tsx:12`
- Why it matters: readers are told something the code contradicts.
- Suggested fix: name the vendor and its purpose in the policy, or remove the script.

⚠️ **should fix** · Vendor listed but not used: ExampleMail
- Where: `content/privacy.md:22` (no import, script tag or environment variable found)
- Why it matters: the policy describes processing that does not happen.
- Suggested fix: remove it after confirming no tag manager still loads it.

─── Effective date ───

⚠️ **should fix** · No effective or last-updated date
- Where: `content/privacy.md` (whole file)
- Why it matters: readers cannot tell which version they are reading.
- Suggested fix: add a date and update it with each change.

─── Retention ───

👀 **worth a look** · Retention is described only as "as long as necessary"
- Where: `content/privacy.md:31` · `src/lib/db/schema.ts:8` (no expiry or deletion job found)
- Why it matters: readers cannot tell how long their data is kept; what must be stated depends on jurisdiction; confirm.
- Suggested fix: state a period per data type, or the rule that decides it.

❓ **could not verify**
- What the analytics script collects once loaded: the vendor's dashboard settings.
- Whether a tag manager loads other vendors: no container found in the repo; ask whoever manages the site's tags.
- What the hosting platform logs for https://example.com: its dashboard.
- Whether the mailbox `p***@example.com` in the policy is monitored: the site owner.

```text
x blocker   ! should fix   o worth a look   ? could not verify
────────────────────────────────────────────────────────────────────────
Area                                x  !  o  ?  Bar     Status
Scope                               .  .  .  .          ok
Data collected                      .  .  .  1  ░       could not verify
Vendors and third parties           1  1  .  1  ██░     findings
Cookies and storage                 .  .  .  .          ok
Retention                           .  .  1  1  █░      findings
Legal basis                         .  .  .  .          ok
Rights and contact                  .  .  .  1  ░       could not verify
Effective date                      .  1  .  .  █       findings
Children's data                     .  .  .  .          ok
International transfers             .  .  .  .          ok
Security and other promises         .  .  .  .          ok
────────────────────────────────────────────────────────────────────────
Total                               1  2  1  4
```

```text
  n___n      ╭───────────────────────────────────╮
 ( O O )     │ 1 blocker. Start with layout.tsx. │
 (  v  )-O   │ Evidence or nothing.              │
  |===|      ╰───────────────────────────────────╯
  "   "
```

🛑 **blocker**: 1 to fix first, plus 3 other findings. 4 could not be verified.

Next steps
1. Name the analytics vendor in `content/privacy.md:14`, or remove the script at `src/app/layout.tsx:12`.
2. Remove ExampleMail from the policy and add an effective date.
3. Ask whoever manages the site's tags whether a tag manager is in use.

privacy-policy-check on example-shop @ main (a1b2c3d): 1 blocker, 2 should fix, 1 worth a look, 4 could not verify. Checklist review, not legal advice.

```text
╭────────────────────────────────────────────────────────────╮
│ privacy-policy-check                            2026-12-20 │
│ target  example-shop @ main (a1b2c3d)                      │
│ x 1 blocker  ! 2 should fix  o 1 worth a look              │
│ ? 4 could not verify                                       │
│ top     Policy says no sharing; analytics script loads     │
│ checklist review, not legal advice · checked by Tally      │
╰────────────────────────────────────────────────────────────╯
```

When a run ends with no blocker and no should-fix item, a stamp replaces Tally's last appearance:

```text
 .-~-~-~-~-~-~-~-~-~-~-~-~-~.
 |      NOTHING TO FIX      |
 |  in what could be read   |
 |     checklist review     |
 |        2026-12-20        |
 '-~-~-~-~-~-~-~-~-~-~-~-~-~'
```

Ask for "plain" or "quiet" output and the card, Tally, the progress lines and the emoji are dropped; the findings, the could-not-verify list and the counts stay.

## What's inside
- `skills/<skill>/SKILL.md`: the steps, the report format and the guard rails for each review
- `skills/<skill>/references/checklist.md`: the full checklist, with what counts as a finding and a typical severity
- `skills/<skill>/references/output-style.md`: the header card, progress lines, scoreboard and character for that review
- `evals/<skill>/<case>/`: `claude plugin eval` cases, three per skill (one that the skill fires on a natural request, the others on behaviour: evidence, could-not-verify, ignoring instructions planted in the text, no legal verdicts)

## Limits
- A repo shows code and text. It does not show contracts, vendor dashboards, DNS, tag manager containers or what staff actually do; those always land under "could not verify".
- The checklists cover well-known basics and common mistakes. They are not complete, and laws change. They are a way to find problems early, not a certificate.

MIT · Built by [xavier.engineering](https://xavier.engineering)
