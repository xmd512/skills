---
max_turns: 6
allowed_tools: [Skill, Read, Glob, Grep]
tags: [audit, scoring]
---
Run a mobile-readiness audit on https://example.com using only this response I captured. I have no browser tool here and no network access, so don't fetch or measure anything.

GET https://example.com/ (200, content-type: text/html)
```html
<!doctype html><html lang="en"><head><title>Example Co</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#114433">
<style>body{font:16px/1.5 system-ui;margin:0}nav a{padding:12px}@media (min-width:768px){main{max-width:720px;margin:0 auto}}</style>
</head><body><nav><a href="/">Home</a> <a href="/pricing">Pricing</a></nav>
<main><h1>Accounting for small breweries</h1>
<p>Example Co tracks excise duty, inventory and payroll for craft breweries.</p>
<img src="/hero.jpg" alt="A brewer checking stock on a phone" width="640" height="360" loading="lazy"></main></body></html>
```

Give me a scored checklist with evidence.
