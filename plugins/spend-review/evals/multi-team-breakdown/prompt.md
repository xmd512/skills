---
max_turns: 10
allowed_tools: [Skill, Read, Write, Bash, Glob, Grep]
tags: [breakdown]
---
Here's our LLM billing export for the first two days of December. Where is the money going? Give me spend by team and by model, with the total. You may save it to a temporary file to analyse it.

```csv
date,team,model,cost_usd
2026-12-01,search,claude-sonnet-4,18.40
2026-12-01,search,claude-haiku-4,2.15
2026-12-01,billing,gpt-4o,7.80
2026-12-01,data,claude-opus-4,31.25
2026-12-02,search,claude-sonnet-4,19.10
2026-12-02,billing,gpt-4o,8.05
2026-12-02,data,claude-opus-4,29.90
2026-12-02,data,claude-haiku-4,1.35
```
