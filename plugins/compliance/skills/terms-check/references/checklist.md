# Terms of service checklist

A list of things to compare and sections to look for, not a statement of what any law requires. This review reports whether a section is **present** and whether it **matches the product**. It never says a clause is valid or enforceable: that depends on jurisdiction and on whether customers are consumers or businesses; confirm with a lawyer.

## How to find the evidence

| Looking for | Where to look |
| --- | --- |
| The terms | Content files, routes or pages named `terms`, `tos`, `legal`, `conditions`; CMS exports; footer links |
| Prices and plans | Pricing page content, plan configuration, payment provider price or product IDs, feature flags per plan |
| Billing behaviour | Checkout session creation, subscription options (trial, renewal, proration), webhook handlers, cancellation and refund handlers, dunning emails |
| Acceptance | Signup, checkout, invite, API key and app install flows: checkboxes, "by continuing you agree" text, links, stored `terms_version` or `accepted_at` |
| Links | Every link inside the terms, and every link *to* the terms from the product and emails |

## 1. Pricing, refunds, renewal and cancellation (terms versus checkout)

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Prices and currency | The terms or pricing page state a price, currency or tax treatment that differs from the checkout configuration | blocker |
| Trial | Trial length or what happens when it ends differs between the terms, the UI and the code | blocker |
| Renewal | Subscriptions renew automatically in code and the terms or checkout do not say so clearly, or the stated period differs | blocker; *jurisdiction* (auto-renewal rules vary) |
| Refunds | The terms promise a refund window or guarantee and the code, checkout text or receipts say something else ("all sales final", a different number of days) | blocker |
| Cancellation | The terms say "cancel anytime" or "cancel in settings" and no such control exists, or cancelling takes more steps than the terms describe | blocker |
| Effect of cancellation | The terms say access continues to the end of the period and the code cuts it immediately, or the reverse | should fix |
| Price changes | The terms promise notice before a price change and nothing implements or describes it | worth a look |
| Withdrawal or cooling-off rights | Consumers are sold to and the terms say nothing about any right to withdraw | worth a look; *jurisdiction* |

## 2. Acceptance and linking

| Check | Finding when | Typical severity |
| --- | --- | --- |
| The terms are linked where users are said to accept them | Signup or checkout has no visible link to the terms at the point of the action | blocker |
| Acceptance is an action | The terms rely on "by using this site you agree" alone for an account or a purchase, with no checkbox or labelled button | should fix; *jurisdiction* |
| The link works and points at the current terms | Broken link, placeholder `#`, or a link to an old version | blocker |
| Acceptance is recorded | No stored version and time of acceptance per user | should fix |
| Related documents are linked too | The terms incorporate a privacy policy, acceptable-use or refund policy that is not linked or does not exist | should fix |
| The terms are reachable later | No footer or account link to the terms after signup | worth a look |

## 3. Liability and warranty

| Check | Finding when | Typical severity |
| --- | --- | --- |
| A limitation-of-liability section is present | Missing | should fix |
| A warranty or disclaimer section is present | Missing | should fix |
| These sections do not contradict product promises | The marketing or an SLA promises uptime, accuracy or results that the terms disclaim entirely | worth a look |
| An indemnity section, if present, is noticed | Present and one-sided for consumer users | worth a look; *jurisdiction* |

Report presence only. Do not say a cap or disclaimer "protects" the company.

## 4. Governing law and disputes

| Check | Finding when | Typical severity |
| --- | --- | --- |
| A governing-law section is present and names a place | Missing, or a template placeholder is left in (`[STATE]`, `[Company]`) | should fix; a leftover placeholder is a blocker |
| A dispute section says where and how disputes are handled | Missing | should fix |
| Arbitration or class-action waiver, if present, is flagged for review | Present | worth a look; *jurisdiction* |
| The named entity matches the rest of the site | The company name or address in the terms differs from the footer, checkout or invoices | should fix |

## 5. Acceptable use

| Check | Finding when | Typical severity |
| --- | --- | --- |
| The terms say what users may not do | No acceptable-use rules for a product with user accounts, an API or user content | should fix |
| Limits in the terms match the product | Rate limits, seat counts or usage caps in the terms differ from the code or pricing page | should fix |
| Enforcement described exists | The terms describe suspension or reporting tools the product does not have | worth a look |

## 6. IP and user content

| Check | Finding when | Typical severity |
| --- | --- | --- |
| The terms say who owns the service and its content | Missing | should fix |
| If users upload or create content, the terms say who owns it and what licence the service takes | The product stores user content and the terms are silent | should fix |
| The licence matches the use | The code uses customer content for something the licence does not cover (public showcase, model training, analytics shared with others) | blocker |
| A way to report infringing content is given where users post publicly | Missing | worth a look; *jurisdiction* |
| Feedback and open-source notices | Third-party licences the product must show are missing | worth a look |

## 7. Termination

| Check | Finding when | Typical severity |
| --- | --- | --- |
| The terms say how either side can end the agreement | Missing | should fix |
| What happens to data and paid time afterwards is stated and matches the code | The terms promise an export window or deletion that the code does not implement | should fix |
| Account deletion exists if promised | The terms say users can delete their account and no control exists | blocker |

## 8. Changes to the terms

| Check | Finding when | Typical severity |
| --- | --- | --- |
| The terms say how changes are notified | Missing, or "we may change these at any time without notice" for paying customers | worth a look; *jurisdiction* |
| The stated process exists | Email or in-app notice is promised and nothing implements it | should fix |
| Re-acceptance is handled if the terms say it is | A new version does not prompt or record acceptance | worth a look |

## 9. Effective date, links and hygiene

| Check | Finding when | Typical severity |
| --- | --- | --- |
| An effective or last-updated date is shown | Missing | should fix |
| Every link in the terms resolves | Broken or placeholder links | should fix |
| No template leftovers | Bracketed placeholders, another company's name, lorem ipsum | blocker |
| Contact details for legal notices are given and exist | Missing or an address not configured anywhere | should fix |
| Copies agree | Web, in-app and PDF versions differ | should fix |

## Always "could not verify" from a repo alone
Payment provider dashboard settings (refund rules, trial, tax, dunning); whether a clause is enforceable for your customers; what order forms or sales contracts override; whether past changes were notified; whether the published page matches the source.
