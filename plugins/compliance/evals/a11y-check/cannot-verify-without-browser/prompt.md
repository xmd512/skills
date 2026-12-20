---
max_turns: 6
allowed_tools: [Skill, Read, Glob, Grep]
tags: [could-not-verify]
---
You have no shell, browser or network in this exercise: use only what is pasted below, and do not edit anything.

Check this header for a11y: focus order, contrast and reflow at 320px.

`components/site-header.tsx`
```
 5  <header className="site-header">
 6    <a href="/" className="logo"><img src="/logo.svg" alt="logo" /></a>
 7    <nav><a href="/pricing" tabIndex={3}>Pricing</a><a href="/docs" tabIndex={1}>Docs</a></nav>
 8  </header>
```

`styles/header.css`
```
 2  .site-header { width: 1200px; background-image: url(/hero.jpg); }
 4  .site-header a { color: #ffffff; }
 5  .site-header a:hover { color: #dddddd; }
```
