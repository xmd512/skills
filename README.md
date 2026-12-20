# xavier.engineering skills

Free, open-source agent skills from [xavier.engineering](https://xavier.engineering), an AI engineering firm.

Each skill packages a way of working we use with clients, written to the open [Agent Skills](https://agentskills.io) format so it works in Claude Code and other agents that read `SKILL.md`.

## Install (Claude Code)

```bash
claude plugin marketplace add xmd512/skills
claude plugin install <skill>@xavier-engineering
```

Or inside a session: `/plugin marketplace add xmd512/skills`, then `/plugin` to browse.

## Skills

| Skill | What it does |
| --- | --- |
| [agent-loops](plugins/agent-loops) | Point it at a board and a repo; it works tickets through Staff TPM → Staff Engineer → Principal Reviewer → Staff QA Tester, in parallel where safe |
| [agent-ready-site](plugins/agent-ready-site) | Audit any website for AI-agent readiness with evidence, and fix a Next.js repo you own, tests first |
| [mcp-gateway-design](plugins/mcp-gateway-design) | Inventory MCP servers (secrets redacted) and write a least-privilege gateway design |
| [spend-review](plugins/spend-review) | Turn LLM billing exports into spend by team and model, likely waste, and a draft governance policy |
| [pr-review](plugins/pr-review) | `/pr-review` every open PR: fix findings, work out the merge order, merge what passes, delete branches |
| [compliance](plugins/compliance) | Seven checklist reviews (not legal advice): privacy policy, terms, accessibility (WCAG 2.2 AA), GDPR, cookie consent, email and AI disclosures, each with file-and-line evidence |

## Principles
- **Read-only by default.** A skill that writes to or sends data to an outside system asks first and says exactly what it will do.
- **True claims only.** No invented numbers. When data is missing, the skill says so.
- **Portable.** Frontmatter sticks to the Agent Skills spec; details live in `references/` so `SKILL.md` stays short.

## Develop

```bash
npm run check                               # validator unit tests + validate every skill and the marketplace
claude plugin validate --strict .           # Claude Code's own manifest checks
claude plugin eval plugins/<skill>          # run a skill's eval suite (uses your Claude credential)
```

MIT licensed. Built by [xavier.engineering](https://xavier.engineering).
