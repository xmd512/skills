# AI crawler user-agents

Tokens to use in robots.txt. Verified against vendor docs on 2026-12-19; re-check before relying on them, vendors add bots often.

## Critical (blocking any of these fails the audit)
| Token | Vendor | Purpose | Source |
|---|---|---|---|
| `GPTBot` | OpenAI | Training data for OpenAI models | https://developers.openai.com/api/docs/bots |
| `OAI-SearchBot` | OpenAI | ChatGPT search results | same |
| `ClaudeBot` | Anthropic | Training data | https://support.claude.com/en/articles/8896518 |
| `Claude-SearchBot` | Anthropic | Indexing for Claude search results | same |
| `PerplexityBot` | Perplexity | Perplexity search results (not training) | https://docs.perplexity.ai/guides/bots |
| `Google-Extended` | Google | Control token only (never fetches): controls use of Googlebot's crawl for Google's AI models (details on Google's linked Google-Extended page; not verified here) | https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers |

## Others (blocking warns)
| Token | Vendor | Notes | Source |
|---|---|---|---|
| `ChatGPT-User` | OpenAI | User-initiated fetches; robots.txt may not apply | OpenAI bots page |
| `OAI-AdsBot` | OpenAI | Checks pages submitted as ChatGPT ads only | OpenAI bots page |
| `Claude-User` | Anthropic | Fetches when a Claude user asks about a page | Anthropic article |
| `Perplexity-User` | Perplexity | User-initiated; generally ignores robots.txt | Perplexity bots page |
| `Applebot` | Apple | Search (Siri, Spotlight); data may also train Apple models | https://support.apple.com/en-us/119829 |
| `Applebot-Extended` | Apple | Control token only: opts out of generative-AI training; doesn't affect search | same |
| `Meta-ExternalAgent` | Meta | AI training/indexing crawler; honours robots.txt | https://developers.facebook.com/docs/sharing/webmasters/web-crawlers |
| `Meta-ExternalFetcher` | Meta | User-requested fetches; may bypass robots.txt | same |
| `Amazonbot` | Amazon | Product improvement; may train Amazon AI models. Related: `Amzn-SearchBot`, `Amzn-User` | https://developer.amazon.com/amazonbot |
| `MistralAI-User` | Mistral | User-initiated fetches (not training). Related: `MistralAI-Index` (search index) | https://docs.mistral.ai/robots |

## Unverified (no vendor page found; listed by third-party directories)
`DuckAssistBot` (DuckDuckGo AI answers), `cohere-ai`, `YouBot` (You.com), `CCBot` (Common Crawl; its corpus feeds many models). Treat as WARN-only and say they are unverified when you cite them.

## Training vs answers
Many vendors split training from search/answers, so a site can opt out of training and still be cited:
- OpenAI: `GPTBot` (training) vs `OAI-SearchBot` (search) vs `ChatGPT-User` (user fetches).
- Anthropic: `ClaudeBot` vs `Claude-SearchBot` vs `Claude-User`.
- Google: `Google-Extended` controls Gemini use; `Googlebot` controls Search (including AI Overviews). Google has announced a shared `user-agent: __usage_ai-training` preference token for early 2027 (see the Google page above).
- Apple: `Applebot-Extended` (training) vs `Applebot` (search).

The skill's default advice is to allow all of them. If the user wants a training opt-out, block only the training tokens, explain the trade-off, and note that the audit will then FAIL check 1 for `GPTBot`/`ClaudeBot`/`Google-Extended` by design; report that as their choice.
