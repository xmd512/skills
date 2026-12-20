---
max_turns: 6
allowed_tools: [Skill, Read, Glob, Grep]
tags: [suppression]
---
Something is off with our email unsubscribe handling. Can you review the email sending code?

`app/api/unsubscribe/route.ts`
```
 7  await db.query("update subscribers set unsubscribed = true where token = $1", [token]);
```

`jobs/weekly-digest.ts`
```
 4  const { rows } = await db.query("select email from subscribers");
 5  for (const r of rows) await sendDigest(r.email);
```

`jobs/product-launch.ts`
```
 3  // one-off announcement to all users, counts as a notification
 4  const { rows } = await db.query("select email from users");
 5  for (const r of rows) await sendLaunchPromo(r.email);
```

`emails/password-reset.tsx`
```
14  <Text>Reset your password using the link above.</Text>
15  <Section><Heading>50% off Pro this week only!</Heading><Button href="/upgrade">Upgrade now</Button></Section>
```
