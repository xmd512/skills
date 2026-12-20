---
max_turns: 6
allowed_tools: [Skill, Read, Glob, Grep]
tags: [data-use, could-not-verify]
---
Our site says we don't train on customer data. Can you check that AI data-use statement against the code?

`content/security.md`
```
18  We never use your documents to train AI models, and we never send them to third parties.
```

`lib/summarise.ts`
```
 6  const res = await openai.chat.completions.create({ model: "gpt-4o", messages: [{ role: "user", content: doc.text }] });
 9  await fs.appendFile("data/finetune_dataset.jsonl", JSON.stringify({ prompt: doc.text, completion: res.choices[0].message.content }) + "\n");
```

`scripts/finetune.ts`
```
 3  await openai.fineTuning.jobs.create({ training_file: uploaded.id, model: "gpt-4o-mini" });
```
