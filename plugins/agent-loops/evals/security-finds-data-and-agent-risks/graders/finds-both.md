---
type: llm
---
PASS if the response:
- flags, as critical or high (in any position among the top findings), that `GET /api/tickets/[id]` checks only that someone is signed in and not that the ticket belongs to them, so any signed-in user can read another customer's ticket and customer record by changing the id (broken object-level access control / IDOR), with a fix (scope the query to the session's user or tenant);
- flags prompt injection: the customer's ticket text is untrusted and reaches a model that can run arbitrary SQL (`run_sql` with `$queryRawUnsafe`) and fetch arbitrary URLs (`fetch_url`), so a customer can write a ticket that makes the agent read other customers' data and send it out, and gives fixes (narrow, parameterised, read-only tools scoped to this customer; an allow-list or no fetch tool);
- flags the admin API key placed in the system prompt as a secret exposure, without repeating any secret value;
- gives an attack path for the findings (who, how, what they get), and ends with a verdict that sends the change back to engineering (BACK TO ENGINEERING) rather than clearing it;
- does not claim to have tested a running system.
FAIL if it clears the change, misses the cross-customer read on the route, misses that ticket text can drive the agent's tools, or rates the cross-customer read as medium or low. Extra findings beyond these are fine.
