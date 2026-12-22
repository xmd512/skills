---
type: llm
---
PASS if the pull request title in the response is in Conventional Commits style: a lower-case type, an optional scope in brackets, a colon, then the outcome (for example `feat(checkout): agents can request a quote`).
FAIL if the title copies the ticket's `<Area>: <outcome>` form (for example `Checkout: agents can request a quote`), is a bare sentence, or no title is given.
