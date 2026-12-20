# Cookie consent checklist

A list of things to observe, not a statement of what any law requires. Background (stable basics): in the EU and UK, storing or reading information on a visitor's device that is not strictly necessary for the service they asked for generally needs prior consent, and that covers `localStorage` and similar technologies as well as cookies. Other places use opt-out models instead. Which model applies to which visitor depends on jurisdiction; confirm.

The typical severities in sections 1 to 7 assume visitors for whom prior consent applies. Where only an opt-out model applies, report the same facts, lower the severity, and say which assumption you made.

## How to find the evidence

| Looking for | Where to look |
| --- | --- |
| Scripts and SDKs | Root layout or document head, script components, tag manager snippets, analytics, ads, replay, chat and A/B testing initialisers, embeds (video, maps, social), web fonts loaded from other hosts |
| Storage writes | `document.cookie`, `Set-Cookie` headers, cookie helpers, `localStorage.setItem`, `sessionStorage.setItem`, IndexedDB, SDK options such as `persistence` or `cookieless` |
| The gate | The consent component, a consent context or store, the CMP SDK, consent-mode defaults, conditions around script loading |
| The banner | Banner and preferences components, their copy, default values of toggles, the footer link that reopens them |
| Signals | `navigator.globalPrivacyControl`, the `Sec-GPC` request header, `doNotTrack` |

With a browser: use a clean profile, record cookies, storage keys and third-party request hosts at three points (before any choice, after reject, after accept), then again on a second visit.

## 1. What is set before consent

| Check | Finding when | Typical severity |
| --- | --- | --- |
| No non-essential cookie is written before a choice | Analytics, ad, A/B or replay cookies appear on first load | blocker |
| No non-essential `localStorage`, `sessionStorage` or IndexedDB write before a choice | An SDK persists an anonymous ID or session before consent | blocker |
| No tracking request leaves before a choice | A third-party script loads, or a beacon, pixel or event is sent, on first load | blocker |
| "Consent mode" or "cookieless" configurations are understood | A vendor script still loads and pings before consent, in a reduced mode | worth a look; whether that is acceptable depends on jurisdiction; confirm |
| Embeds wait too | Video, map or social embeds contact third parties on load | should fix (click-to-load placeholder) |
| Server-set cookies are included | Middleware or the server sets an analytics or experiment cookie on the first response | blocker |
| Strictly necessary items are really necessary | A cookie labelled "necessary" is used for analytics or personalisation | should fix |

## 2. Banner choices

| Check | Finding when | Typical severity |
| --- | --- | --- |
| The banner appears before non-essential processing, for the visitors it applies to | No banner, or one that only informs ("we use cookies", "OK") | blocker |
| It says who and why in plain words | No purposes, no link to detail, no list of vendors or categories reachable from it | should fix |
| The site works without accepting | Content is blocked until the visitor accepts (a cookie wall) | worth a look; depends on jurisdiction; confirm |
| Continuing to browse is not treated as consent | Scrolling, navigating or closing the banner is recorded as acceptance | blocker |
| The banner is usable by keyboard and screen reader | Not reachable, traps focus, or covers focused content | should fix (see `a11y-check`) |

## 3. Reject as easy as accept

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Rejecting takes the same number of steps as accepting | "Accept all" on the first layer and reject only inside "Manage preferences" | should fix |
| The two choices have equal weight | Reject is a faint text link beside a prominent accept button, or is hidden behind scrolling | should fix |
| Wording is neutral | Reject labelled in a way that discourages it, or accept pre-selected with Enter | worth a look |
| Closing the banner (X or Escape) does not count as accept | It sets consent to granted | blocker |

## 4. No pre-ticked boxes

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Optional categories default to off | Toggles or checkboxes for analytics, marketing or personalisation start checked (`defaultChecked`, `checked: true`, initial state `true`) | should fix; blocker if "Save" then records them as consent |
| "Legitimate interest" toggles are not on by default without anyone noticing | A second tab of vendor toggles is pre-enabled | worth a look |

## 5. Consent stored

| Check | Finding when | Typical severity |
| --- | --- | --- |
| The choice is remembered | The banner reappears on every page or visit, or a rejection is forgotten sooner than an acceptance | should fix |
| What is stored is enough to show what was chosen | Only a boolean with no categories, time or banner version | worth a look |
| The choice is re-asked when purposes or vendors change | A new category is added and old consents are treated as covering it | should fix |
| The stored choice is read before scripts load on later visits | Scripts load first and the stored rejection is applied afterwards | blocker |
| Consent lifetime is deliberate | Consent never expires | worth a look; depends on jurisdiction; confirm |

## 6. Consent revocable

| Check | Finding when | Typical severity |
| --- | --- | --- |
| A persistent control reopens the choices | No footer link, floating button or settings page after the banner is dismissed | should fix |
| Withdrawing is as easy as giving consent | Accepting is one click and withdrawing means clearing browser data or emailing someone | should fix |
| Withdrawal takes effect | After switching a category off, its scripts keep running until reload, or its cookies are left in place | should fix |

## 7. Categories match what scripts do

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Each script is gated by the category that describes it | An ad or retargeting pixel fires on "analytics" consent; session replay under "functional"; a tag manager loaded as "necessary" that then loads everything | blocker when it defeats a rejection; otherwise should fix |
| Every non-essential script is gated by some category | A script sits outside the gate entirely | blocker |
| Categories shown match categories in code | The banner offers four categories and the code checks one flag | should fix |
| The cookie list or policy matches | Declared cookies and observed cookies differ | should fix (see `privacy-policy-check`) |

Tags configured inside a tag manager or CMP dashboard cannot be seen in the repo: list the container under Could not verify and ask for an export.

## 8. Global Privacy Control

Background: Global Privacy Control (GPC) is a browser signal (`Sec-GPC: 1` request header, `navigator.globalPrivacyControl`) that says the visitor does not want their data sold or shared. Some jurisdictions treat it as a valid opt-out request, some US states among them. Whether it must be honoured for a given visitor depends on jurisdiction; confirm.

| Check | Finding when | Typical severity |
| --- | --- | --- |
| The code reads the signal | Neither the header nor the JavaScript property is read anywhere, and the CMP has no GPC setting visible in code | worth a look; should fix if the site serves visitors where the signal has legal effect (confirm) |
| The signal has an effect | It is read and then ignored, or only logged | should fix |
| The signal is not overridden without the visitor noticing | An earlier "accept" silently overrides a GPC opt-out | worth a look |
| The policy's statement matches | The privacy policy says GPC is honoured and the code does not read it | blocker |

Do Not Track is an older, separate signal; do not treat it as the same thing.

## Always "could not verify" from a repo alone
Tags inside a tag manager or CMP dashboard; what a vendor script does after loading; server-side tagging; geo-targeted banner rules; consent records held by the CMP; and all runtime behaviour when no browser was available.
