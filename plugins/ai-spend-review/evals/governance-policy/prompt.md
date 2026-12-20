---
max_turns: 12
allowed_tools: [Skill, Read, Write, Bash, Glob, Grep]
tags: [policy]
---
Draft a governance policy for our AI spend based on this usage export. You may save it to a temporary file to analyse it.

```csv
date,team,model,requests,input_tokens,output_tokens,cache_read_input_tokens,cost_usd
2026-12-01,support-bot,claude-opus-4,800,4800000,96000,0,79.20
2026-12-01,internal-tools,claude-haiku-4,500,400000,60000,0,0.70
2026-12-02,support-bot,claude-opus-4,820,4920000,98400,0,81.18
2026-12-02,internal-tools,claude-haiku-4,520,410000,62000,0,0.72
```
