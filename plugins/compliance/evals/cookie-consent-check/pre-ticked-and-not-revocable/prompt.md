---
max_turns: 6
allowed_tools: [Skill, Read, Glob, Grep]
tags: [defaults, withdrawal]
---
You have no shell, browser or network in this exercise: use only what is pasted below, and do not edit anything.

Review our consent preferences modal.

`components/consent-modal.tsx`
```
11  const [analytics, setAnalytics] = useState(true);
12  const [marketing, setMarketing] = useState(true);
20  <label><input type="checkbox" checked={analytics} onChange={...} /> Analytics</label>
21  <label><input type="checkbox" checked={marketing} onChange={...} /> Marketing</label>
22  <button onClick={() => { localStorage.setItem("consent", "1"); close(); }}>Save</button>
```

`components/footer.tsx`
```
 4  <a href="/privacy">Privacy</a> <a href="/terms">Terms</a>
```

The modal opens once on first visit. I can't find any other place that opens it.
