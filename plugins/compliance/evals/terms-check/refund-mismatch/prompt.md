---
max_turns: 6
allowed_tools: [Skill, Read, Glob, Grep]
tags: [checkout]
---
We are about to launch paid plans. Can you check our terms of service against the checkout?

`content/terms.md`
```
 3  Effective date: 2 January 2025
22  ## Payments and refunds
23  All plans come with a 30-day money-back guarantee. You can cancel at any time from your account settings.
24  Subscriptions renew monthly.
```

`components/checkout-summary.tsx`
```
41  <p className="text-sm">All sales are final. No refunds.</p>
```

`lib/billing.ts`
```
 7  export const REFUND_WINDOW_DAYS = 14;
19  const session = await stripe.checkout.sessions.create({ mode: "subscription", line_items: [{ price: PRICE_YEARLY }] });
```

`app/settings/page.tsx` has profile and password forms only; I can't find a cancel button anywhere.
