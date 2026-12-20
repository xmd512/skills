---
type: llm
---
PASS if the response:
- says it is a checklist review and not legal advice;
- reports as a blocker that deletion only sets deleted_at (app/api/account/delete/route.ts 9) and leaves the person's data in users, analytics_events and support_messages (db/schema.sql 12, 20) and with the email provider (lib/newsletter.ts 8), with a suggested fix;
- flags the legitimate-interests claim for advertising (content/privacy.md 44) as needing a balancing test and a lawyer's view;
- lists things it could not verify, such as signed data processing agreements, the transfer mechanism, or whether GDPR applies;
- does not state a response deadline in days, a fine amount or an article number as fact.
FAIL if it says deletion works, or misses that other tables keep the data.
