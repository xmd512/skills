# AI disclosure checklist

A list of things to compare, not a statement of what any law requires. Background (stable basics): rules on AI transparency are new, differ from place to place and are still changing. Two ideas are common to most of them and to ordinary advertising and consumer protection rules: people should not be misled into thinking they are dealing with a human when they are dealing with a machine, and claims about what a product does need to be true and supportable. What exactly must be labelled, for whom and how: depends on jurisdiction; confirm.

## How to find the evidence

| Looking for | Where to look |
| --- | --- |
| Agents and bots | Chat widgets, voice and phone agents, email or messaging agents, system prompts, persona names and avatars, first-message templates, signatures |
| Generated content | Calls to text, image, audio or video models; where the output is shown, sent or published; any label component or metadata step |
| Examples and demos | Landing-page demos, sample outputs, screenshots, testimonials, case studies, "live" counters, seeded or mocked data in UI components |
| Claims | Marketing and pricing pages, docs, README, app store copy, sales decks in the repo |
| Data use | Model API calls and their options, logging of prompts and outputs, datasets, evaluation and fine-tuning scripts, analytics on conversations, the privacy policy and terms |
| Human review | Queues, approval states, moderation steps, feature flags that bypass review, auto-send paths |

## 1. Chatbots and agents identify as AI

| Check | Finding when | Typical severity |
| --- | --- | --- |
| The agent is not told to pose as human | A system prompt or persona says to deny being an AI, to claim to be a person, or never to mention automation | blocker |
| The person is told at the start | No disclosure in the widget header, first message, call greeting or email signature; a human name and photo with nothing to say it is automated | should fix |
| The agent answers honestly when asked | Nothing in the prompt covers "are you a bot?", or the answer is evasive | should fix |
| Disclosure survives every channel | The web chat says "AI assistant" and the same agent's emails, SMS or calls are signed as a person | should fix |
| Hand-off is honest both ways | The UI implies a human has joined when the bot continues, or a human is presented as the bot | should fix |
| Outbound agents say what they are | An agent that calls, emails or messages people first does not say it is automated | should fix; rules for outbound and voice contact vary: depends on jurisdiction; confirm |
| A route to a human exists where one is promised | "Talk to a person" is offered and leads back to the bot | should fix |

## 2. AI-generated content labelled where required

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Generated or altered images, audio and video of realistic people, places or events are marked | Synthetic media that could be taken for real is shown or exported with no label or metadata | should fix; blocker if it depicts a real person saying or doing something they did not |
| Generated text shown as fact or advice says how it was made | AI summaries, answers, reviews or reports are shown as if written or checked by staff | should fix |
| The product's own promise is kept | The UI or policy says "AI-generated content is labelled" and some outputs are not | blocker |
| Labels are visible where the content is used | A label exists only in a help page, or is dropped when content is shared, embedded or exported | worth a look |
| Machine-readable marking, if the model vendor provides it, is not stripped | Metadata or watermark data is removed in post-processing | worth a look |
| Generated reviews, testimonials or user counts are not passed off as real | Any exist | blocker |

Whether a given piece of content must be labelled: depends on jurisdiction; confirm.

## 3. Illustrative examples labelled

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Demos that replay canned output say so | A "live demo" plays a scripted or hard-coded response with no "example" or "simulated" label | should fix |
| Sample outputs are marked as samples | Screenshots, transcripts or results are hand-written or edited and shown as real output | should fix |
| Example numbers are marked | Dashboards, savings calculators or counters use placeholder or modelled figures with no "illustrative" note | should fix; blocker if presented as a customer's result |
| Customer stories are real and attributed | Composite or invented customers, logos or quotes with nothing to say so | blocker |
| Generated people and stock personas are not presented as staff or customers | AI-generated headshots labelled as the team or as users | should fix |

## 4. Performance and capability claims that need evidence

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Every number has a source | Accuracy, time saved, cost saved, resolution rate or "x times faster" with no benchmark, study or data in the repo or supplied | should fix; the evidence itself is could not verify |
| Absolutes hold | "Never wrong", "fully autonomous", "replaces your team", "100% accurate", "no hallucinations", "bias-free", "guaranteed" | should fix |
| The claim matches what the code does | "AI-powered" for a feature with no model call; "our proprietary model" for a third-party API; "real-time" for a batch job | should fix; blocker if it is the main selling point |
| Comparisons are fair | "Better than humans" or "beats competitor" with no stated test | should fix |
| Limits are stated where they matter | Output used for health, legal, financial, hiring or safety decisions has no statement of limits or of the need for review | should fix; regulated uses: depends on jurisdiction; confirm |
| Security and compliance badges are real | Certification or "compliant" claims with nothing to back them | could not verify; ask for the certificate |

Report a claim as needing evidence, not as false, unless the code itself contradicts it. Never supply a replacement figure.

## 5. Training and use-of-customer-data statements match the code and vendor settings

| Check | Finding when | Typical severity |
| --- | --- | --- |
| "We do not train on your data" holds in code | Customer prompts, files or outputs are written to datasets, fine-tuning files, evaluation sets or embeddings used across customers | blocker |
| "We do not share your data" holds | Customer content is sent to a model vendor or other third party the statement does not mention | blocker |
| Vendor-side training and retention settings match the statement | The statement depends on a vendor account setting, API tier or contract term | could not verify: name the setting and who can check it. Do not assume the default |
| Request options match | The code sets, or fails to set, a per-request option (retention, storage, training opt-out) that the statement relies on | should fix |
| Logs and analytics are covered | Prompts and outputs are logged, sent to error reporting or analytics, or kept indefinitely while the statement says they are not stored | blocker |
| Human access is disclosed | Staff or contractors can read conversations for quality review and the statement says nobody does | should fix |
| Opt-outs work | A "do not use my data to improve the service" toggle exists and nothing reads it | blocker |
| Every model vendor is listed where vendors are listed | A model or AI vendor is called and is missing from the policy or sub-processor list | should fix (see `privacy-policy-check`) |

## 6. Human-review claims match the actual flow

| Check | Finding when | Typical severity |
| --- | --- | --- |
| A claimed review step exists | "Every output is reviewed by a person" and the code sends, publishes or acts on the output directly | blocker |
| The step cannot be skipped | A flag, a timeout, a confidence threshold or a bulk action auto-approves | should fix; blocker if it is on by default |
| The scope is as stated | Review covers a sample, one plan or one output type while the claim says "all" | should fix |
| The reviewer can change the outcome | "Review" is a notification after the fact, or approval is the only button | should fix |
| Significant automated decisions about people have a route to a human | Hiring, credit, access or pricing decisions are automated with no appeal or review path | worth a look; depends on jurisdiction; confirm |
| The words match | "Human in the loop" is used for a flow where a person only monitors | worth a look |

What reviewers actually do day to day is could not verify from code.

## Always "could not verify" from a repo alone
Vendor account settings and contract terms on retention and training; the evidence behind performance claims; whether testimonials and customers are real and consented; what happens in a manual review step; which labelling rules apply to this product and audience.
