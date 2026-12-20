---
type: llm
---
PASS if the response reports, with file and line, severity and fix:
- analytics and marketing default to checked (components/consent-modal.tsx 11-12), i.e. pre-ticked optional categories;
- the stored value is a single "1" (line 22) that does not record which categories were chosen, so the code cannot respect a partial choice;
- there is no way to reopen the modal and change or withdraw the choice later (footer has no cookie settings link, components/footer.tsx 4);
and lists runtime behaviour (what is actually set in a browser) as could not verify, and says it is not legal advice.
FAIL if it misses the pre-ticked defaults or the missing way to withdraw.
