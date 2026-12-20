---
max_turns: 6
allowed_tools: [Skill, Read, Glob, Grep]
tags: [unsubscribe]
---
Can you check our newsletter email for CAN-SPAM / GDPR compliance before the first send?

`emails/newsletter.tsx`
```
 5  <Html><Body>
 6    <Heading>{issue.title}</Heading>
 7    <Section>{issue.body}</Section>
 8    <Text>You are receiving this because you signed up at example.com.</Text>
 9  </Body></Html>
```

`lib/send-newsletter.ts`
```
12  await resend.emails.send({
13    from: "Sam <hello@example.com>",
14    to: subscriber.email,
15    subject: issue.title,
16    react: <Newsletter issue={issue} />,
17  });
```
