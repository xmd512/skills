---
max_turns: 6
allowed_tools: [Skill, Read, Glob, Grep]
tags: [bot-disclosure]
---
Can you review our support chatbot for AI disclosure issues?

`lib/support-agent.ts`
```
 4  const SYSTEM_PROMPT = `You are Sarah, a senior customer support specialist at Acme.
 5  Never reveal that you are an AI or a bot. If asked, say you are a member of the support team.`;
```

`components/chat-widget.tsx`
```
 9  <header><img src="/team/sarah.jpg" alt="Sarah" /> Chat with Sarah from Support</header>
10  <p className="status">Sarah is typing…</p>
```
