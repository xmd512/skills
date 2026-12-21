---
max_turns: 8
allowed_tools: [Skill, Read, Glob, Grep]
tags: [designer, design-spec]
---
You're the Principal Designer. Take this ticket now. You have no tool access to the board or the repo in this session, so write out exactly what you would post on the ticket.

#51 Orders: customers can filter their order list by status
**Depends on:** none
**Touches:** src/app/orders
**Design:** needed
## Goal
On /orders, a customer can narrow the list to Open, Shipped or Cancelled orders.
## Inputs required from Sam
- [ ] None
## Acceptance criteria
- [ ] Choosing a status shows only orders with that status
- [ ] The chosen status survives a page refresh
