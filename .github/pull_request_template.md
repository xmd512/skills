## Summary
<!-- What this changes and why, in two or three sentences. Link the issue: Closes #123 -->

## Key changes
-

## Review first
<!-- Where a reviewer should look first, and any risk (a skill that writes or sends, a rename, a new script). -->

## Checks
<!-- Paste the result of each. Evals use your own Claude credential; say which cases passed. -->
- `npm run check`:
- `npm run typecheck`:
- `node scripts/validate.mjs --no-todo`:
- `claude plugin validate --strict .`:
- `claude plugin eval plugins/<name>`:

## Checklist
The numbers are the [contribution rules](https://github.com/xmd512/skills/blob/main/CONTRIBUTING.md#contribution-rules).

- [ ] Tests were written first; every script I changed has a test (rule 1)
- [ ] `npm run check`, `npm run typecheck`, `node scripts/validate.mjs --no-todo` and `claude plugin validate --strict .` pass (rule 2)
- [ ] No new dependencies (rule 3)
- [ ] One skill or one concern, small diff (rule 4)
- [ ] The skill meets the full checklist: three eval cases including a skill-fires case, README with a real example run, marketplace entry, README row (rule 5)
- [ ] Frontmatter uses spec keys only (rule 6)
- [ ] Read-only by default; asks before any write or send (rule 7)
- [ ] Every claim is true and sourced; nothing invented (rule 8)
- [ ] No secrets, local paths or personal data; fixtures are synthetic (rule 9)
- [ ] No marketing in `SKILL.md` (rule 10)
- [ ] Commit messages say what and why (rule 11)
- [ ] No published skill renamed or removed without an issue (rule 12)
- [ ] CI is green; I have not merged this myself (rule 13)
- [ ] I ran `claude plugin eval` for the skills I changed and reported the result
