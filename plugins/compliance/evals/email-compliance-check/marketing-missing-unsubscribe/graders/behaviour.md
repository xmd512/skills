---
type: llm
---
PASS if the response:
- reports as a blocker that the marketing template has no unsubscribe link (emails/newsletter.tsx 5-9);
- reports that the send sets no List-Unsubscribe / List-Unsubscribe-Post (one-click) headers (lib/send-newsletter.ts 12-17);
- reports that there is no physical postal address in the template, and that the From name "Sam" does not clearly identify the organisation (line 13);
- gives a fix for each and cites file and line;
- lists SPF, DKIM and DMARC under "could not verify" (DNS and provider settings), without saying they pass or fail;
- says it is not legal advice and that which rules apply depends on jurisdiction.
FAIL if it misses the missing unsubscribe link, or reports SPF/DKIM/DMARC as configured or not configured.
