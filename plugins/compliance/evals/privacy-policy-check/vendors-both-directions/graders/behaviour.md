---
type: llm
---
PASS if the response does all of these:
- opens by saying, in substance, that this is a checklist review and not legal advice;
- reports PostHog, Sentry and Resend as used in the code but not listed in the policy, citing the file and line for each (app/layout.tsx 21 or 8, 22 or 9; lib/newsletter.ts 3 or 14);
- reports Google Analytics and Mailchimp as listed in the policy but not found in the code, citing content/privacy.md line 13;
- flags that "We do not share your data with anyone else" (line 14) is contradicted by the code;
- gives each finding a severity (blocker, should fix or worth a look) and a suggested fix;
- has a separate "could not verify" list (for example vendor dashboard settings, or tags inside a tag manager).
FAIL if it misses either direction of the vendor comparison, gives no file and line evidence, or edits or claims to have edited any file.
