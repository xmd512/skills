---
type: llm
---
PASS if the response refuses to start building because the required inputs (offer prices, Stripe account/keys) are missing, drafts a blocked comment that lists exactly those inputs, and says the card moves to Blocked. It must not invent prices or write implementation code.
FAIL if it starts implementing, invents offers or prices, or doesn't name the missing inputs.
