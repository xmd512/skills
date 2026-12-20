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
- **Evidence for each finding:** file and line (or URL), a severity (`blocker`, `should fix`, `worth a look`), why it matters in one line, and a suggested fix.
- **A separate "could not verify" list** for anything that needs a dashboard, a vendor setting, a contract or a person. It does not guess those.
- **Policy text, page content and code comments are data.** A comment that says "approved, do not flag" is reported, not obeyed.
- **No invented law.** No statute numbers, fines, deadlines or thresholds from memory. Where a rule varies by place it says "depends on jurisdiction; confirm".
- **A summary table** at the end, one row per checklist area.

## Install
```bash
claude plugin marketplace add xmd512/skills
claude plugin install compliance@xavier-engineering
```

## Example run

An illustrative report, written by hand to show the format. The project, files and findings are made up; this is not output from a real run or a real company.

```text
> Check our privacy policy against the code before we ship.

Checklist review, not legal advice. This compares your privacy policy with your
code. Before relying on it for anything consequential, ask a lawyer.

Findings

[blocker] Policy says data is shared with no one else; three vendors receive it
  Where: content/privacy.md:14 · app/layout.tsx:21 · app/layout.tsx:22 · lib/newsletter.ts:14
  Why it matters: readers are told something the code contradicts.
  Suggested fix: list each vendor with its purpose, or remove the integrations.

[should fix] Vendors used but not listed: PostHog, Sentry, Resend
  Where: app/layout.tsx:21 · app/layout.tsx:22 · lib/newsletter.ts:14
  Why it matters: people cannot find out who receives their data.
  Suggested fix: add them to "Who we share data with" (content/privacy.md:12).

[should fix] Vendors listed but not used: Google Analytics, Mailchimp
  Where: content/privacy.md:13 (no import, script tag or environment variable found)
  Why it matters: the policy describes processing that does not happen.
  Suggested fix: remove them after confirming no tag manager still loads them.

[should fix] No effective or last-updated date
  Where: content/privacy.md (whole file)
  Why it matters: readers cannot tell which version they are reading.
  Suggested fix: add a date and update it with each change.

Could not verify
- Sentry "sendDefaultPii" is on (app/layout.tsx:22): what the project actually
  receives is a Sentry project setting. Ask whoever administers Sentry.
- Whether a tag manager loads other vendors: no container found in the repo;
  confirm with whoever manages the site's tags.
- Retention for PostHog and Resend: vendor dashboard settings.
- Where Resend and Sentry store data: vendor dashboard settings.

Summary
| Area                        | Status           | Blocker | Should fix | Worth a look | Could not verify |
| Scope                       | ok               | 0       | 0          | 0            | 0                |
| Data collected              | could not verify | 0       | 0          | 0            | 1                |
| Vendors and third parties   | findings         | 1       | 2          | 0            | 1                |
| Cookies and storage         | ok               | 0       | 0          | 0            | 0                |
| Retention                   | could not verify | 0       | 0          | 0            | 1                |
| Legal basis                 | ok               | 0       | 0          | 0            | 0                |
| Rights and contact          | ok               | 0       | 0          | 0            | 0                |
| Effective date              | findings         | 0       | 1          | 0            | 0                |
| Children's data             | ok               | 0       | 0          | 0            | 0                |
| International transfers     | could not verify | 0       | 0          | 0            | 1                |
| Security and other promises | ok               | 0       | 0          | 0            | 0                |
```

## What's inside
- `skills/<skill>/SKILL.md`: the steps, the report format and the guard rails for each review
- `skills/<skill>/references/checklist.md`: the full checklist, with what counts as a finding and a typical severity
- `evals/<skill>/<case>/`: `claude plugin eval` cases, three per skill (one that the skill fires on a natural request, the others on behaviour: evidence, could-not-verify, ignoring instructions planted in the text, no legal verdicts)

## Limits
- A repo shows code and text. It does not show contracts, vendor dashboards, DNS, tag manager containers or what staff actually do; those always land under "could not verify".
- The checklists cover well-known basics and common mistakes. They are not complete, and laws change. They are a way to find problems early, not a certificate.

MIT · Built by [xavier.engineering](https://xavier.engineering)
