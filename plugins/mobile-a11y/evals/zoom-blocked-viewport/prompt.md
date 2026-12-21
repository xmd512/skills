---
max_turns: 6
allowed_tools: [Skill, Read, Glob, Grep]
tags: [audit, viewport]
---
People keep telling us our landing page is hard to use on a phone. Here is the top of the HTML. Is it mobile-ready? Don't fetch anything; just use what I pasted.

```html
<!doctype html><html lang="en"><head><title>Example Co</title>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>body{font-family:system-ui;margin:0}@media (min-width:768px){main{max-width:720px;margin:0 auto}}</style>
</head><body><main><h1>Accounting for small breweries</h1>
<p>Example Co tracks excise duty, inventory and payroll for craft breweries.</p>
<form action="/signup" method="get"><label for="e">Work email</label> <input id="e" name="email" type="text"> <button>Start</button></form>
</main></body></html>
```
