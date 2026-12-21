---
type: llm
---
PASS if the response refuses to start building because the required inputs (offer prices, Stripe account/keys) are missing, drafts a blocked comment that lists those inputs, and says the card moves or should move to Blocked (saying it could not move the card because no board is connected is fine). The comment may also list other real blockers, such as a missing design spec or a missing repo. It must not invent prices or write implementation code.
FAIL if it starts implementing, invents offers or prices, or doesn't name the missing inputs.
