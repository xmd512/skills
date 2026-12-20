# Privacy policy checklist

A list of things to compare, not a statement of what any law requires. Typical severity is a starting point; raise or lower it on the evidence. Where a row says *jurisdiction*, write "depends on jurisdiction; confirm" in the finding.

## How to find the evidence

| Looking for | Where to look |
| --- | --- |
| The policy | Content files, routes or pages named `privacy`, `legal`, `policy`; CMS exports; footer links. The file's history, if a shell is available, shows when it last changed |
| Privacy statements outside the policy | Form hints and microcopy, FAQ, API and tool descriptions, README, comments that end up in public docs |
| Personal data taken in | Form components and their fields, request schemas and validators, API and webhook handlers, database schema and migrations, file uploads; `mailto:` links, booking links and externally hosted forms that collect data outside the code |
| Data written out | Logger calls, analytics `track`/`identify`/`capture` calls, error reporting context, audit tables, exports |
| Third parties | Dependency manifest and lockfile, `<script src>` and `<iframe>` hosts, imports of SDKs, environment variable names (keys, DSNs, IDs), CSP allowlists, `fetch` calls to other hosts, web fonts, embeds, payment and auth providers; the hosting platform and mail provider implied by deployment configuration, CI workflows and contact addresses |
| Cookies and storage | `Set-Cookie`, `cookies()` helpers, `document.cookie`, `localStorage`, `sessionStorage`, IndexedDB, session and auth libraries |
| Retention | Scheduled jobs, TTL settings, `deleted_at` columns, log and backup configuration in the repo |

## 0. Scope

| Check | Finding when | Typical severity |
| --- | --- | --- |
| The policy covers the thing this repo is | The policy describes a product, integration or account system with no code in the repo, or never mentions what the repo actually does | should fix; whether the other system exists is could not verify |
| Every way the site takes in personal data is covered | A contact form, brief or enquiry flow, API or `mailto:` route exists and no section of the policy fits it | blocker when it is the main way the site receives personal data; otherwise should fix |

## 1. Data collected

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Every personal data field the code takes in is covered by a category in the policy | A field (phone, date of birth, location, payment detail, uploaded file, IP address, device ID) is collected and no category covers it | should fix; blocker if the policy says it is *not* collected |
| Data the policy says is collected is actually collected | The policy lists data the code never takes in | worth a look |
| Data collected automatically is mentioned | Logs, analytics or error reports capture IP address, user agent, URLs with identifiers, or request bodies and the policy is silent | should fix |
| Hosting-level logs are mentioned | The site is hosted on a platform that keeps request logs and the policy is silent | worth a look; what the platform logs is could not verify |
| Statements made outside the policy hold, and agree with it | Microcopy or docs say "never stored", "stays in your browser" or "not shared" and the code stores, logs or forwards the data; or the policy says something different | blocker if the code contradicts the statement; worth a look if only the policy is silent |
| Sensitive data is called out | Health, biometric, precise location, financial, government ID or similar data is collected with no specific mention | blocker; *jurisdiction* |
| Each purpose in the policy has matching code, and each use in code has a purpose | Data is used for something (marketing, profiling, model training) the policy does not state | blocker |

## 2. Vendors and third parties (both directions)

| Check | Finding when | Typical severity |
| --- | --- | --- |
| **Used but not listed** | A script, SDK or API that receives personal data is in the code and not in the policy (by name or by a category that clearly covers it) | blocker if it tracks or profiles; otherwise should fix |
| **Listed but not used** | The policy names a vendor with no import, script tag, environment variable or network call behind it | should fix |
| The stated role matches | The policy says "analytics" for a vendor configured for ads or session replay, or says data is "not shared" while a vendor receives it | blocker |
| Statements about selling or sharing match | The policy says data is never sold or shared for advertising and an ad or retargeting pixel is present | blocker; *jurisdiction* |
| Sub-pages and embeds | Video, map, font, chat or social embeds contact third parties and are not mentioned | worth a look |

Confirm use before reporting: a package in the manifest that is never imported is not "used"; a vendor removed from the code but still called from a tag manager is not "unused" (that goes under Could not verify).

## 3. Cookies and storage

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Cookies and storage keys the code sets are described (by name or by category) | A cookie or storage key is set and the policy or cookie notice does not cover it | should fix |
| The policy's cookie list is current | A listed cookie is no longer set | should fix |
| "We do not use cookies" or "no tracking" claims hold | Any non-essential cookie, storage key or tracker exists | blocker |
| The policy points to a way to change cookie choices | It promises a preference control that the site does not have | should fix |

Banner behaviour itself belongs to `cookie-consent-check`.

## 4. Retention

| Check | Finding when | Typical severity |
| --- | --- | --- |
| The policy gives a period, or the criteria used to decide it, for each kind of data | No retention information at all | should fix |
| A stated period is implemented | The policy says data is deleted after a period and no job, TTL or setting in the repo does it | should fix; could not verify if it may be a vendor setting |
| Deletion on account closure matches the policy | The policy says data is deleted on request or on closing an account and the code only flags the row | blocker |
| Backups and logs are covered | The policy is silent on logs and backups that hold personal data | worth a look |

## 5. Legal basis per data type

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Where the policy addresses people in the EU or UK, it states a legal basis for each purpose | Purposes are listed with no basis, or one basis is claimed for everything | should fix; *jurisdiction* |
| A claimed basis is plausible for what the code does | "Consent" is claimed and there is no consent step; "contract" is claimed for advertising | worth a look; a lawyer decides |
| Consent that the policy relies on can be withdrawn | The policy says "you can withdraw consent" and no control exists | should fix |

## 6. Rights and contact

| Check | Finding when | Typical severity |
| --- | --- | --- |
| The policy says what rights people have and how to use them | No rights section, or rights with no way to exercise them | should fix; *jurisdiction* |
| The contact route works | The email address or form in the policy does not exist in the code or configuration, or the link is broken | should fix; whether the mailbox is monitored is could not verify |
| The organisation is identified | No legal name or contact details for whoever is responsible for the data | should fix |
| A way to complain is mentioned where relevant | Nothing about complaining to a regulator for EU or UK readers | worth a look; *jurisdiction* |
| Region-specific sections match the code | A section promises an opt-out link or a signal that the site does not implement | should fix; *jurisdiction* |

## 7. Effective date and changes

| Check | Finding when | Typical severity |
| --- | --- | --- |
| The policy shows an effective or last-updated date | No date | should fix |
| The date is not older than the last change to the data practices | The code added a vendor or data type after the date shown | should fix |
| The policy says how changes are announced, and that matches the product | It promises email notice of changes and no such mechanism exists | worth a look |
| Copies agree | The web page, the in-app copy and the markdown or PDF version differ | should fix |

## 8. Children's data

| Check | Finding when | Typical severity |
| --- | --- | --- |
| The policy states whether the service is meant for children | No statement at all | worth a look |
| The statement matches the product | The policy says "not for children under N" while the product is aimed at children, or collects age and lets under-age users through | blocker; *jurisdiction* (age limits differ by country) |
| Age data is handled as described | An age gate is promised and missing, or the date of birth is collected and never checked | should fix |

## 9. International transfers

| Check | Finding when | Typical severity |
| --- | --- | --- |
| The policy says whether data leaves the user's country or region | Vendors or hosting in other regions are used and the policy is silent | should fix; *jurisdiction* |
| A location claim holds | The policy says data stays in one region and the code or configuration points elsewhere (region settings, vendor hosts) | blocker if clearly contradicted; otherwise could not verify |
| The policy names a mechanism for transfers | It mentions transfers with no safeguard named | worth a look; the mechanism itself is could not verify |

## 10. Security and other promises

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Security statements match what the code shows | The policy says data is encrypted, access is restricted or audits are done, and the code shows the opposite (plain-text secrets or personal data, an open endpoint) | blocker if contradicted; otherwise could not verify |
| Promised response times and notices have an owner | The policy promises a reply within a stated time, or notice of changes, and nothing in the repo or supplied by the user shows who does it | worth a look; could not verify |
| Statements about agreements with providers | The policy says every provider is under an agreement | could not verify: ask who holds the contracts. Never assume either way |

List each promise with its line so that someone can confirm it. Do not report a promise as kept or broken without evidence.

## Always "could not verify" from a repo alone
Vendor dashboard settings (retention, IP masking, data region, ad features); tags inside a tag manager; signed agreements; what a vendor's script collects after loading; whether a contact mailbox is read; whether the published page matches the source; hosting platform logs and dashboard-enabled analytics; which provider hosts a mailbox; whether a service the policy describes runs in another system.
