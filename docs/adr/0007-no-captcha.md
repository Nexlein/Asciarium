# ADR 0007: No CAPTCHA: request checks, a signed form token, limits per network

- Status: Superseded by [ADR 0015](0015-one-fish-per-browser-limits-only-against-scripts.md), partly: the tank's cap and the order of the counters; by [ADR 0020](0020-command-budget-per-network.md), partly: the count per instance and the edge cache's guard; by [ADR 0021](0021-reports-per-block.md), partly: reports per block too
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/Asciarium/pull/1)

## Context

A public form attracts bots, and the free Redis tier can run out ([ADR 0002](0002-upstash-redis-over-rest.md)). A third-party CAPTCHA would break the CSP ([ADR 0005](0005-strict-csp-no-third-party.md)), add friction and track visitors.

## Decision

Checks that need no Redis run first, in this order:

| Guard        | Rule                                                                                                                                                                                                                                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Per instance | before anything else but health, each function instance counts the requests of a network in its memory, all routes together (they are one function), as keyed hashes: an IPv4 address or IPv6 /64 300 an hour, an IPv4 /24 or IPv6 /48 1500 (`server/instance-limit.ts`); no Redis command is spent past them |
| Method, size | POST only for writes; body at most 2 KB                                                                                                                                                                                                                                                                       |
| Origin       | present, and exactly one of the allowed origins of the environment; no CORS headers sent                                                                                                                                                                                                                      |
| Type         | `Content-Type: application/json` checked before parsing                                                                                                                                                                                                                                                       |
| Honeypot     | a hidden field (class, `tabindex="-1"`, `autocomplete="off"`, `aria-hidden`) a person never fills                                                                                                                                                                                                             |
| Form token   | `v1.<issued at>.<nonce>.<HMAC>` with `ASCIARIUM_FORM_KEY`, from `GET /api/form-token` (no Redis, `private, no-store`) when the form opens; valid 3 s to 30 min                                                                                                                                                |
| Name, parts  | [ADR 0004](0004-moderation.md)                                                                                                                                                                                                                                                                                |
| Cookie       | its signature ([ADR 0003](0003-one-fish-per-browser-signed-cookie.md)); the fish it names is the first Redis read, before the token is spent                                                                                                                                                                  |
| Query string | the list and health routes refuse any, and an `Authorization` header (with it, Vercel's CDN never answers from its cache): the edge cache cannot be bypassed                                                                                                                                                  |

Then Redis:

| Guard       | Rule                                                                                                                                                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Token reuse | each nonce once (`SET NX`, 30 min)                                                                                                                                             |
| Per network | IPv4 address, IPv6 /64: 10 fish per hour, 30 per day; IPv4 /24, IPv6 /48: 30 per hour, 100 per day; fixed windows on UTC hours and days ([ADR 0006](0006-ip-hash-24-hours.md)) |
| Whole tank  | 300 new fish per day                                                                                                                                                           |
| Reports     | 10 per address (IPv4 address, IPv6 /64) per day                                                                                                                                |

A request's counters move together: when one is full, the request is refused and none counts it, so refused attempts never use up the limits; `Retry-After` gives the end of the window that refused it.

At the edge: one Vercel firewall rate-limit rule on `/api/` per IP, set by the owner ([Vercel](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting)).

## Consequences

- One IPv6 connection holds billions of addresses: counting by /64 and /48 keeps the limits real.
- Each guard has its own test, and the order is tested too: a refused request costs no Redis command.
- After the first deploy: check that `/api` responses carry no `access-control-allow-origin` (Vercel adds one to static files).
- Plan B if spam gets through: Vercel BotID, Basic mode (free, invisible); its CSP needs to be checked first ([BotID](https://vercel.com/docs/botid)).

## Errata

- 2026-12-06, Then Redis, Reports: "10 per network per day" → "10 per address (IPv4 address, IPv6 /64) per day"
- 2026-12-06, Then Redis, Whole tank: "300 new fish per day" → "500 new fish per day" (changed by [ADR 0015](0015-one-fish-per-browser-limits-only-against-scripts.md); the table still shows the original number)
- 2026-12-08, Errata, the 2026-12-06 line on Whole tank: listed as an erratum → not one: 500, the cap the code uses (`LIMITS.tankPerDay` in `server/rules.ts`), is a decision of [ADR 0015](0015-one-fish-per-browser-limits-only-against-scripts.md), so the table keeps the 300 decided here ([ADR 0016](0016-errata-in-accepted-adrs.md): a changed decision is not an erratum)
