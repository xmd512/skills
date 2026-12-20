---
max_turns: 6
allowed_tools: [Skill, Read, Glob, Grep]
tags: [vendors]
---
Can you check our privacy policy against the code before we ship? I think the vendor list has drifted.

`content/privacy.md`
```
12  ## Who we share data with
13  We use Google Analytics to understand how the site is used and Mailchimp to send our newsletter.
14  We do not share your data with anyone else.
```

`app/layout.tsx`
```
 8  import posthog from "posthog-js";
 9  import * as Sentry from "@sentry/nextjs";
21  posthog.init(process.env.NEXT_PUBLIC_POSTHOG_KEY, { api_host: "https://eu.i.posthog.com" });
22  Sentry.init({ dsn: process.env.NEXT_PUBLIC_SENTRY_DSN, sendDefaultPii: true });
```

`lib/newsletter.ts`
```
 3  import { Resend } from "resend";
14  await resend.contacts.create({ email, audienceId });
```

I searched the repo: there is no Google Analytics or Mailchimp code, script tag or environment variable anywhere.
