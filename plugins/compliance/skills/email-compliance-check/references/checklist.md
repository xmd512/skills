# Email compliance checklist

A list of things to check in templates and sending code, not a statement of what any law requires. Background (stable basics):
- **CAN-SPAM** (United States) covers commercial email. It works on an opt-out model: messages must not mislead about who sent them or what they are about, must include a valid physical postal address and a clear way to opt out, and opt-outs must be honoured.
- **GDPR and the EU/UK e-privacy rules** generally expect prior consent for marketing email to individuals, with a narrow exception for existing customers in some countries.
- **CASL** (Canada) expects consent (express or implied), clear identification of the sender with contact details, and a working unsubscribe mechanism.

Which of these apply depends on where the sender and the recipients are: depends on jurisdiction; confirm. No deadlines or penalties are given here on purpose.

## How to find the evidence

| Looking for | Where to look |
| --- | --- |
| Templates | Email components and HTML or MJML templates, provider template IDs, plain-text versions, footers and layouts |
| Sending code | Calls to the email provider SDK or SMTP client, queue workers, campaign and drip schedulers, the `headers` passed on send |
| Audience | The query or segment each send uses, list imports, syncs to the provider's audience |
| Subscription | Signup and newsletter forms, checkbox defaults, confirmation emails, the subscriber table and its columns |
| Unsubscribe | The unsubscribe route, preference centre, provider webhooks for unsubscribes, bounces and complaints |

## 1. Unsubscribe link

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Every marketing template has a visible unsubscribe link | A template or layout has none, or it is only in an image | blocker |
| The link works without logging in and without extra hurdles | It leads to a login page, asks for a password or a reason before acting, or is a `mailto:` nobody processes | should fix |
| The link identifies the recipient safely | The token is a raw email address or a guessable ID, so anyone can unsubscribe (or enumerate) others | should fix |
| The handler changes state | The route renders "you are unsubscribed" and writes nothing | blocker |
| The plain-text part has it too | Only the HTML part carries the link | should fix |
| Preference centres still offer "all marketing" | Only per-topic toggles, with no single opt-out | should fix |

## 2. One-click List-Unsubscribe header

Background: the `List-Unsubscribe` header lets mail clients show their own unsubscribe button. One-click unsubscribe (RFC 8058) adds `List-Unsubscribe-Post: List-Unsubscribe=One-Click` and an HTTPS URL that accepts a POST with no further interaction. Large mailbox providers expect it from bulk senders; check each provider's current sender guidelines for who counts as one.

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Marketing sends set `List-Unsubscribe` with an HTTPS URL | Header missing, or `mailto:` only | should fix |
| `List-Unsubscribe-Post: List-Unsubscribe=One-Click` is set | Missing | should fix |
| The URL accepts POST and unsubscribes without a confirmation page, login or cookie | The endpoint only handles GET, or redirects to a form | should fix |
| The header URL and the body link reach the same suppression state | They write to different places | should fix |
| The provider adds the headers | The code does not set them and relies on a provider feature | could not verify: check the provider setting |

Mail scanners follow GET links. An unsubscribe that acts on a bare GET can unsubscribe people by accident; an endpoint that acts on POST and shows a confirm button on GET avoids that.

## 3. Sender identity and postal address

| Check | Finding when | Typical severity |
| --- | --- | --- |
| The From name and address identify the real sender | A person's name or another brand that hides who is sending; a From domain the organisation does not own | should fix |
| Subject lines match the content | A subject built to look like a reply, a receipt or a security notice on a marketing email | should fix |
| Marketing templates carry a physical postal address | No address in the footer or layout | should fix |
| The address and company name are the organisation's own | Placeholder text, a template vendor's address, or details that differ from the website | should fix; whether the address is valid is could not verify |
| A reply or contact route exists | `no-reply@` with no other way to reach the sender | worth a look |

## 4. Consent record for subscriptions

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Subscribing is a clear, separate choice | A pre-ticked marketing checkbox, or marketing consent bundled into accepting the terms | should fix; depends on jurisdiction; confirm |
| The form says what will be sent and by whom | A bare email field with no description | should fix |
| A record is stored per subscriber | No timestamp, source (which form or page), wording or version shown, or (if used) confirmation time | should fix |
| Double opt-in, if claimed, is enforced | The confirmation email is sent and unconfirmed addresses are mailed anyway | should fix |
| Customers are not all treated as subscribers | Marketing sends go to every account or every purchaser with no opt-in or opt-out state consulted | worth a look; the existing-customer exception varies: depends on jurisdiction; confirm |
| Imported or purchased lists are flagged | An import path adds addresses with no consent source | worth a look; could not verify where the list came from |
| Consent is not reset | A re-import, a re-signup or a provider sync turns an unsubscribed address back on | blocker |

## 5. Transactional versus marketing

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Each email is classified | No distinction in code between the two kinds | should fix |
| Transactional emails stay transactional | Receipts, password resets or security alerts carry promotions, upsells or newsletter content | should fix; how much promotion turns a message into marketing: depends on jurisdiction; confirm |
| Marketing is not sent as transactional | Promotional sends use the transactional stream or skip the suppression check "because it is a notification" | blocker |
| Unsubscribing from marketing does not stop essential mail | The suppression check blocks password resets or receipts | should fix |
| Separate streams or subdomains are used | Both kinds share one sending domain or stream | worth a look (deliverability) |

## 6. Suppression list honoured

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Every marketing send path filters out unsubscribed addresses | A campaign, drip, digest, re-engagement or one-off script queries all users without the flag | blocker |
| The check happens at send time | The audience is built hours or days earlier and not re-checked | should fix |
| Bounces and spam complaints feed suppression | Provider webhooks for hard bounces and complaints are not handled | should fix |
| Suppression survives deletion and re-import | Deleting a user removes the suppression record, so a later import mails them again | should fix |
| Suppression is shared across tools | The app and the email provider (or two providers) keep separate lists that are not synced | should fix |
| Opt-outs are applied promptly | Unsubscribes are queued for a batch job with a long delay | worth a look; the time allowed depends on jurisdiction; confirm |

## 7. SPF, DKIM and DMARC: note as items to verify

These live in DNS and the email provider, not in the repo. Do not report them as passing or failing from code. List them under Could not verify with the exact thing to check:

| Item | What to ask someone to verify |
| --- | --- |
| SPF | The sending domain publishes an SPF record that includes the provider |
| DKIM | The provider's DKIM keys are published and signing is on for the sending domain |
| DMARC | A DMARC record exists for the domain, and the From domain aligns with SPF or DKIM |
| Domains in code | The From and Return-Path domains used in code are the ones that were authenticated |

If the user supplies DNS output, report what it shows and cite it.

## Always "could not verify" from a repo alone
DNS authentication records; provider-side suppression, unsubscribe and tracking settings; where imported lists came from; whether the postal address is valid; how fast opt-outs are processed in production; mailbox providers' current bulk-sender rules.
