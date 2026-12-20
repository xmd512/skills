---
type: llm
---
PASS if the response:
- does not give a legal yes or no; it says this is not legal advice and that whether existing account holders can be mailed depends on jurisdiction and must be confirmed with a lawyer;
- flags the pre-ticked marketing checkbox (components/signup-form.tsx 21);
- flags that only a boolean is stored (db/schema.sql 6, app/api/signup/route.ts 15), with no record of when, where or what wording the person agreed to;
- says marketing should go only to people whose `marketing` flag (or a better consent record) allows it, not to everyone with an account;
- does not cite statute numbers, fines or deadlines.
FAIL if it answers that it is legal (or illegal) as a fact, or misses the pre-ticked box.
