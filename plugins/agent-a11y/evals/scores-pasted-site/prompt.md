---
max_turns: 6
allowed_tools: [Skill, Read, Glob, Grep]
tags: [audit, scoring]
---
Run an agent-readiness / AEO audit on https://example.com using only these two responses I captured (no network access):

GET https://example.com/llms.txt (200, content-type: text/plain)
```
# Example Co
> Example Co builds accounting software for small breweries.

## Docs
- [Pricing](https://example.com/pricing.md): Plans and prices
- [Guide](https://example.com/guide.md): Getting started
```

GET https://example.com/ (200, content-type: text/html)
```html
<!doctype html><html><head><title>Example Co</title>
<meta name="description" content="Accounting software for small breweries.">
</head><body><main><h1>Accounting for small breweries</h1>
<p>Example Co tracks excise duty, inventory and payroll for craft breweries with fewer than 50 staff. Brewers record each batch once, and Example Co works out the duty owed, updates stock of malt, hops and packaging, and prepares the monthly return for the tax office.</p>
<p>Owners see cash, stock and duty on one screen. Accountants get read-only access. Plans and prices are on the <a href="/pricing">pricing page</a>.</p>
</main></body></html>
```

Give me a scored checklist with evidence.
