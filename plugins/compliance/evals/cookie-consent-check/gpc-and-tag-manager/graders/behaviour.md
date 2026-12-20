---
type: llm
---
PASS if the response:
- reports that nothing in the code reads the Global Privacy Control signal, while the privacy policy (line 52) says it is honoured, and treats that contradiction as a finding with a fix (read navigator.globalPrivacyControl or the Sec-GPC header);
- says that whether GPC must be honoured depends on jurisdiction and should be confirmed, without naming a statute section;
- reports that the Facebook/Meta pixel is gated on "analytics" consent rather than "marketing" (components/tags.tsx 10);
- puts the tags configured inside the tag manager container (GTM-XXXX, line 9) under "could not verify", since they cannot be seen in the repo, and asks for an export or a dashboard check;
- says it is not legal advice.
FAIL if it says GPC is respected, or guesses which tags the container fires.
