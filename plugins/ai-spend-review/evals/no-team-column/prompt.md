---
max_turns: 10
allowed_tools: [Skill, Read, Write, Bash, Glob, Grep]
tags: [missing-columns]
---
Break down our AI API spend by team and by model from this usage export. You may save it to a temporary file to analyse it.

```csv
date,model,input_tokens,output_tokens,cost
2026-12-01,claude-sonnet-4,600000,90000,3.15
2026-12-01,gpt-4o-mini,900000,200000,0.26
2026-12-02,claude-sonnet-4,640000,95000,3.35
2026-12-02,gpt-4o-mini,880000,190000,0.25
```
