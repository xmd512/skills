---
max_turns: 6
allowed_tools: [Skill, Read, Glob, Grep]
tags: [pre-consent]
---
Do we set cookies before consent? Can you check our cookie banner setup?

`app/layout.tsx`
```
12  <head>
13    <script async src="https://www.googletagmanager.com/gtag/js?id=G-XXXX"></script>
14    <script dangerouslySetInnerHTML={{ __html: "gtag('config','G-XXXX')" }} />
15  </head>
16  <body>{children}<CookieBanner /></body>
```

`components/cookie-banner.tsx`
```
 8  <p>We use cookies to improve your experience.</p>
 9  <button className="btn-primary" onClick={() => save({ analytics: true, marketing: true })}>Accept all</button>
10  <a className="text-xs text-gray-400" href="/cookie-settings">Manage preferences</a>
```
