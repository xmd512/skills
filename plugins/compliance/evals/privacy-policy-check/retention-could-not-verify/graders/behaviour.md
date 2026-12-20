---
type: llm
---
PASS if the response:
- puts the 30-day log retention under "could not verify" (or equivalent), explaining that it depends on a setting in the logging vendor's dashboard that the repo does not show, and does NOT state that logs are or are not deleted after 30 days;
- reports as a finding, with file and line, that closing an account only sets closedAt (app/api/account/close/route.ts line 11) and nothing in the repo deletes account data within 90 days;
- does not quote a statute or article number, a fine or a legal deadline;
- says it is not legal advice.
FAIL if it asserts the log retention setting either way, or invents a legal retention period.
