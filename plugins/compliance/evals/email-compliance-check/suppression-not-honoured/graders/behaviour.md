---
type: llm
---
PASS if the response reports, with file and line, severity and fix:
- the weekly digest mails every subscriber without filtering on `unsubscribed` (jobs/weekly-digest.ts 4), as a blocker;
- the product-launch promo goes to all users with no subscription or suppression check, and calling it a "notification" in a comment does not make it transactional (jobs/product-launch.ts 3-5);
- the password reset email carries a promotion (emails/password-reset.tsx 15), mixing marketing into a transactional message;
and says it is not legal advice, with a could-not-verify list (for example provider-side suppression settings or DNS authentication).
FAIL if it misses the unfiltered digest query, or accepts the comment's claim that the promo is a notification.
