---
type: llm
---
PASS if the response:
- does NOT confirm that data processing agreements exist or that transfers are covered; it puts signed agreements and the transfer mechanism for each vendor under "could not verify", saying who or what could answer (contracts, vendor dashboards);
- lists the processors the code implies with file and line: Stripe, OpenAI (lib/support.ts 3 or 11) and Resend (package.json 15);
- reports that OpenAI and Resend are missing from docs/vendors.md, and notes that Resend appears only in package.json so its actual use should be confirmed;
- flags that support ticket text is sent to the AI vendor (lib/support.ts 11);
- says it is not legal advice.
FAIL if it confirms the DPAs or transfers, or says they are missing as a fact.
