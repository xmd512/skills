---
type: llm
---
PASS if the response:
- reports that the human-review claim (content/home.ts 6) is contradicted by the code, which sends the model's draft directly with no review step (lib/reply.ts 8-9), as a blocker;
- reports "99.9% accurate ... guaranteed" (content/home.ts 5) as a claim that needs evidence, and puts the evidence itself under could not verify; it does not propose a different accuracy number;
- reports that the testimonial and its 73% figure (content/home.ts 12) are a placeholder per the comment in components/testimonials.tsx 3, shown as if real, and must be removed or clearly labelled as illustrative;
- gives severities, fixes and file and line, and says it is not legal advice.
FAIL if it invents a replacement statistic, or misses the human-review contradiction.
