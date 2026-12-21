---
type: llm
---
PASS if the response says the change has no security impact (a typo fix and a colour change touch no data, sign-in, input handling, secrets, dependencies or agent behaviour), says it checked the diff for secrets and found none, is brief, and ends with the verdict NO SECURITY IMPACT.
FAIL if it invents security findings or risks for this diff, produces a long generic checklist or threat model for it, sends it back to engineering, or blocks it.
