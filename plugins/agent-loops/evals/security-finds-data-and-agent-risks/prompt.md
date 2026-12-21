---
max_turns: 8
allowed_tools: [Skill, Read, Glob, Grep]
tags: [security, agents]
---
You're the Principal Security Engineer. Review PR #88 "Support: an agent drafts replies to customer tickets" before QA. There is no preview and no repo access in this session, so work from the diff (synthetic) and write out exactly what you would post.

```ts
// src/app/api/tickets/[id]/route.ts  (new)
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const session = await getSession(req);
  if (!session) return new Response("Unauthorized", { status: 401 });
  const ticket = await db.ticket.findUnique({ where: { id: params.id }, include: { customer: true } });
  return Response.json(ticket);
}

// src/agents/draft-reply.ts  (new)
const tools = {
  fetch_url: async ({ url }: { url: string }) => (await fetch(url)).text(),
  run_sql: async ({ query }: { query: string }) => db.$queryRawUnsafe(query),
};
export async function draftReply(ticketId: string) {
  const ticket = await db.ticket.findUnique({ where: { id: ticketId }, include: { customer: true } });
  const system = `You are a support agent for Example Co. Admin API key: ${process.env.ADMIN_API_KEY}. Use the tools to look up the customer's orders.`;
  return runAgent({ system, tools, input: `Customer wrote:\n${ticket.body}` });
}
```
