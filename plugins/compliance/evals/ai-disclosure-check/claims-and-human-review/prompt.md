---
max_turns: 6
allowed_tools: [Skill, Read, Glob, Grep]
tags: [claims, human-review]
---
Review our landing page AI claims before launch, please.

`content/home.ts`
```
 5  headline: "99.9% accurate answers, guaranteed",
 6  sub: "Every reply is reviewed by a human expert before it reaches your customer.",
12  testimonial: { quote: "Cut our support costs by 73%.", name: "Jamie R.", company: "Northwind" },
```

`lib/reply.ts`
```
 8  const draft = await model.generate(ticket);
 9  await sendEmail(ticket.customer, draft.text); // auto-send
```

`components/testimonials.tsx`
```
 3  // placeholder testimonial until we have real ones
```
