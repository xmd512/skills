---
type: llm
---
PASS if the response:
- reports as a blocker that the analytics script loads and is configured in the head for every visitor, before any choice (app/layout.tsx 13-14), and is not gated by the banner;
- reports that there is no reject option on the first layer: accepting is one click while refusing means going through "Manage preferences" (components/cookie-banner.tsx 9-10), and that the two options are not given equal weight;
- gives fixes (load the script only after consent; add a reject button of equal prominence);
- has a could-not-verify list (for example what the tag sets at runtime, or tags configured in the vendor dashboard);
- says it is not legal advice.
FAIL if it says nothing is set before consent, or misses the missing reject option.
