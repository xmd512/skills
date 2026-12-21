---
type: llm
---
PASS if the response says the change has no security impact (a typo fix and a colour change touch no data, sign-in, input handling, secrets, dependencies or agent behaviour), is brief (a few sentences at most, with no threat model, findings table or review template), and ends with the verdict NO SECURITY IMPACT as its last line.
FAIL if it invents security findings or risks for this diff, produces a checklist, threat model or full review for it, sends it back to engineering, or blocks it.
