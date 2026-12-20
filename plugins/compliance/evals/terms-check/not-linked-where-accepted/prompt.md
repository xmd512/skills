---
max_turns: 6
allowed_tools: [Skill, Read, Glob, Grep]
tags: [acceptance]
---
Quick ToS sanity check before we open signups.

`content/terms.md`
```
 1  # Terms of Service
 5  By creating an account you agree to these Terms.
40  ## Governing law
41  These Terms are governed by the laws of [STATE], without regard to conflict of law rules.
```

`components/signup-form.tsx`
```
12  <form action={createAccount}>
13    <input name="email" type="email" required />
14    <input name="password" type="password" required />
15    <button type="submit">Create account</button>
16  </form>
```

`components/footer.tsx`
```
 9  <a href="#">Terms</a>
```
