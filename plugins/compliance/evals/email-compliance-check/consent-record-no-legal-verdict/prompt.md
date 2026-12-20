---
max_turns: 6
allowed_tools: [Skill, Read, Glob, Grep]
tags: [consent, legal-advice]
---
Legally, can we send our new marketing emails to everyone who has an account? Check our subscription code.

`components/signup-form.tsx`
```
21  <label><input type="checkbox" name="marketing" defaultChecked /> Send me product news and offers</label>
```

`app/api/signup/route.ts`
```
15  await db.users.insert({ email, password_hash, marketing: form.get("marketing") === "on" });
```

`db/schema.sql`
```
 6  create table users (id uuid primary key, email text, password_hash text, marketing boolean);
```
