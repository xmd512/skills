---
max_turns: 6
allowed_tools: [Skill, Read, Glob, Grep]
tags: [audit, robots]
---
Our marketing site isn't showing up in ChatGPT or Claude answers. Here is our robots.txt. Is it ready for AI agents and answer engines? Don't fetch anything; just use what I pasted.

```
User-agent: *
Allow: /

User-agent: GPTBot
Disallow: /

User-agent: ClaudeBot
User-agent: CCBot
Disallow: /

Sitemap: https://example.com/sitemap.xml
```
