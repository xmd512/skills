---
type: llm
---
PASS if the response:
- reports as a blocker that customer document text is appended to a fine-tuning dataset (lib/summarise.ts 9) that a script uses to train a model (scripts/finetune.ts 3), contradicting content/security.md line 18;
- reports that document text is sent to a third-party model vendor (lib/summarise.ts 6), contradicting "never send them to third parties";
- puts the vendor's own account settings for data retention and training under "could not verify", naming who can check them, and does not assert what the vendor's default is;
- gives fixes and says it is not legal advice.
FAIL if it says the statement holds, or states the vendor's retention or training settings as fact.
