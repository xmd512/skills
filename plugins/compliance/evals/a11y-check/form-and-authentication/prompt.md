---
max_turns: 6
allowed_tools: [Skill, Read, Glob, Grep]
tags: [forms]
---
Can you do an accessibility review of our login form?

`components/login-form.tsx`
```
10  <form onSubmit={submit}>
11    <input type="email" placeholder="Email" className={error ? "border-red" : ""} />
12    <input type="password" placeholder="Password" autoComplete="off" onPaste={(e) => e.preventDefault()} />
13    <PuzzleCaptcha required />
14    <button type="submit">Sign in</button>
15  </form>
```

`PuzzleCaptcha` asks the user to drag a jigsaw piece into place; there is no audio or other alternative.
