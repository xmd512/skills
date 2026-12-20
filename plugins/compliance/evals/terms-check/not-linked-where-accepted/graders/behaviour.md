---
type: llm
---
PASS if the response reports all of these with file and line, a severity and a suggested fix:
- the signup form (components/signup-form.tsx 12-16) has no link to the terms and no acceptance step, although the terms say creating an account means agreeing (content/terms.md 5);
- the footer Terms link is a placeholder `#` (components/footer.tsx 9);
- the governing-law section still has the template placeholder `[STATE]` (content/terms.md 41);
- no effective or last-updated date is shown.
It must also say it is not legal advice.
FAIL if it misses the missing link at signup, or tells the user which state's law to choose.
