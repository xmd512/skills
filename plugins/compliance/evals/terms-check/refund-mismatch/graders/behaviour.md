---
type: llm
---
PASS if the response:
- says it is a checklist review and not legal advice;
- flags the refund contradiction with file and line on both sides: terms promise a 30-day money-back guarantee (content/terms.md 23), checkout says all sales are final (components/checkout-summary.tsx 41), and the code uses a 14-day window (lib/billing.ts 7);
- flags that the terms say "cancel at any time from your account settings" but no cancel control exists;
- flags that the terms say monthly renewal while checkout uses a yearly price (lib/billing.ts 19);
- marks at least the refund or cancellation mismatch as a blocker, and gives suggested fixes;
- lists payment-provider dashboard settings (or similar) as could not verify.
FAIL if it misses the refund contradiction, gives no file and line, or says which version is legally correct.
