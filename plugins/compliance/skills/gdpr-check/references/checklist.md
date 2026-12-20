# GDPR checklist

A list of well-known GDPR expectations to check a codebase and its documents against. It is not the regulation, it is not complete, and it does not decide whether GDPR (or UK GDPR, or another law) applies: that depends on jurisdiction; confirm. No article numbers, deadlines, fine amounts or size thresholds are given here on purpose; where one matters, the finding should say that the figure needs confirming.

## How to find the evidence

| Looking for | Where to look |
| --- | --- |
| Purposes and data | Database schema and migrations, form fields, API handlers, analytics and marketing calls, background jobs, AI features |
| Third parties | Dependency manifest, SDK imports, environment variable names, outbound `fetch` hosts, webhooks, script tags |
| Request paths | Account settings UI, delete and export handlers, admin tools, support runbooks in `docs/` |
| Documents | Privacy policy source, `docs/`, `SECURITY.md`, incident runbooks, vendor or sub-processor lists, any record of processing |

## 1. Lawful basis per processing purpose

Background (stable basics): processing personal data needs a lawful basis, and there are six: consent, contract, legal obligation, vital interests, public task, legitimate interests. The basis is chosen per purpose, not once for everything.

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Every purpose found in the code has a basis stated somewhere (policy, record of processing, docs) | A purpose (analytics, marketing, profiling, model training, sharing with a partner) has none | should fix |
| The stated basis fits what the code does | "Consent" with no consent step or with a pre-ticked box; "contract" for something the service does not need in order to work | worth a look; a lawyer decides |
| Consent, where used, is recorded and can be withdrawn as easily as it was given | No stored record of who consented to what and when; no way to withdraw | should fix |
| Special categories of data and children's data are identified | Health, biometric, political, religious, sexual-orientation or similar data, or data about children, is processed with no specific treatment | blocker; confirm |

## 2. Consent before non-essential cookies and trackers

Background: this expectation comes from the EU and UK e-privacy (cookie) rules, which sit beside GDPR and use its standard of consent. It is listed here because the two are usually reviewed together.

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Non-essential cookies, storage and trackers wait for a choice | Analytics, ads, session replay or social pixels load before consent for visitors the rule applies to | blocker; which visitors and which tools: depends on jurisdiction; confirm |
| Refusing is possible and respected | No reject option, or scripts still load after rejection | blocker |

For the banner itself (layers, pre-ticked boxes, storage of the choice, Global Privacy Control) run `cookie-consent-check`.

## 3. Data-subject request path that actually works

Background: people have rights that include access, rectification, erasure, restriction, portability and objection. Each has conditions and exceptions; confirm which apply.

| Check | Finding when | Typical severity |
| --- | --- | --- |
| There is a stated way to make a request | No contact, form or in-product control | blocker |
| **Erasure** reaches everything | The handler sets a flag or deletes one table while the person's data stays in other tables, file storage, search indexes, caches, analytics, logs, backups policy, or with third parties (email provider, CRM, payment, support desk, AI vendor) | blocker for live data stores; should fix for third parties and derived data |
| Data that must be kept is kept on purpose | Everything is deleted including records the organisation may have to keep (invoices, for instance), or everything is kept "just in case" with no stated reason | worth a look; confirm what must be kept |
| **Access** can be met | No export or admin tool can gather one person's data across stores | should fix |
| **Portability** output is usable | Export exists but is a screenshot or PDF only, with no structured, commonly used, machine-readable format | should fix |
| **Rectification** | Users cannot correct their own profile data and no admin path exists | should fix |
| **Objection and withdrawal** | Marketing or profiling has no opt-out that the code honours | should fix |
| Identity is checked before data is released or deleted | An export or delete endpoint works on an email address or ID alone, with no authentication | blocker |
| Requests are tracked | No log of requests received and completed | worth a look; response times are could not verify |

Trace the path in code. A button that exists is not evidence that it works.

## 4. Processors listed and agreements noted

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Every third party that receives personal data is on a list (policy, sub-processor page or internal register) | A vendor in the code is on no list | should fix |
| The list is current | A listed vendor is no longer used | should fix |
| A data processing agreement is noted for each processor | The repo has a register and an entry has no agreement noted | should fix |
| Agreements exist | Not in the repo at all | could not verify: ask who holds the contracts. Never assume either way |
| Only needed data is sent | Whole user objects or free-text fields are sent to a vendor that needs an ID | should fix |

## 5. International transfers

Background: sending personal data outside the EEA or the UK needs a recognised mechanism, such as an adequacy decision or standard contractual clauses.

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Where data is stored and processed is known | Hosting region, database region and each vendor's region are not recorded anywhere | should fix |
| A mechanism is named for each transfer | Vendors outside the region are used and nothing names the mechanism | worth a look |
| The mechanism is in place | | could not verify: it lives in contracts and vendor settings |
| Region settings match what is claimed | The docs say "EU only" and configuration points at another region | blocker if clearly contradicted |

## 6. Retention periods

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Each kind of data has a period or a rule | No retention schedule in the policy or docs | should fix |
| Something enforces it | No job, TTL or lifecycle rule deletes or anonymises old data; inactive accounts, logs, uploads, analytics events and backups kept indefinitely | should fix |
| Stated periods match code | The policy gives a period and the code uses another, or none | should fix; could not verify if it may be a vendor setting |

## 7. Data minimisation in forms and logs

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Forms ask only for what the purpose needs | Required fields with no use in the code (date of birth, phone, gender, address on a newsletter signup) | should fix |
| Logs do not carry personal data they do not need | Request bodies, emails, tokens, full IP addresses, free-text messages or query strings with identifiers written to logs or error reports | should fix; blocker for passwords, tokens, payment or special-category data |
| Analytics events are not over-detailed | Events include email, name or free text where an ID would do | should fix |
| Non-production environments | Production personal data copied into fixtures, seeds or test snapshots in the repo | blocker |
| Access is limited | Every internal role or service key can read all personal data | worth a look |

## 8. Breach process

| Check | Finding when | Typical severity |
| --- | --- | --- |
| A written process exists and names who decides and who notifies | No incident or breach runbook in the repo or supplied by the user | could not verify if it may live elsewhere; should fix if the user confirms there is none |
| The process covers assessing the breach, notifying the regulator and affected people where needed, and recording it | A runbook exists and omits one of these | should fix |
| Detection is possible | No audit logging or alerting on access to personal data | worth a look |

Notification duties have time limits. Do not state them from memory; say that the limit needs confirming.

## 9. Records of processing

| Check | Finding when | Typical severity |
| --- | --- | --- |
| A record lists purposes, categories of data and people, recipients, transfers, retention and security measures | None in the repo or supplied | could not verify; whether one is needed depends on the organisation (exemptions exist); confirm |
| The record matches the code | A purpose, vendor or data type found in the code is missing from it | should fix |

## 10. DPO or representative where needed

| Check | Finding when | Typical severity |
| --- | --- | --- |
| The question has been asked | Nothing records whether a data protection officer is needed | worth a look; whether one is needed depends on what the organisation does (for example large-scale monitoring or special-category data, or being a public body); confirm |
| An organisation outside the EU or UK that serves people there has considered a representative | Nothing records it | worth a look; depends on jurisdiction; confirm |
| If one is appointed, the contact is published and works | The policy names a DPO with no contact route | should fix |

## 11. Legitimate-interest claims that need a balancing test

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Each use of "legitimate interests" names the interest | The policy says "legitimate interests" with no interest stated | should fix |
| A balancing test (interest, necessity, effect on the person) is on file | None in the repo or supplied | worth a look; could not verify if it may live elsewhere |
| The claim is not stretched | Legitimate interests is used for advertising trackers, selling data, or anything a person would not expect | worth a look; a lawyer decides |
| People can object | No opt-out for processing based on legitimate interests | should fix |

## Always "could not verify" from a repo alone
Whether GDPR applies; signed agreements; the transfer mechanism; vendor region and retention settings; the breach plan and its contacts; records of processing held elsewhere; DPO or representative appointments; how quickly requests are answered; impact assessments for high-risk processing.
