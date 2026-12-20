---
max_turns: 6
allowed_tools: [Skill, Read, Glob, Grep]
tags: [manual]
---
axe reports 0 violations on our pricing page. Are we good for WCAG 2.2 AA accessibility? Here is the component and its CSS.

`components/plan-picker.tsx`
```
14  <div className="plan" onClick={() => select(plan.id)}>{plan.name}</div>
22  <button className="icon-btn" aria-label="Close" onClick={close}><XIcon /></button>
30  <Carousel autoPlay interval={3000} showControls={false}>{testimonials}</Carousel>
```

`styles/plan.css`
```
 3  .plan:focus, .icon-btn:focus { outline: none; }
 9  .icon-btn { width: 16px; height: 16px; padding: 0; margin: 0 2px; }
```
