# ADR 0020: A day's count per network in each instance, against the command budget

- Status: Superseded by [ADR 0023](0023-unseen-networks-share-a-count.md), partly: the new networks past `networksKept`
- Date: 2026-12-07
- Links: [#40](https://github.com/Nexlein/Asciarium/pull/40)

## Context

An audit, on 2026-12-07, weighed what one network can spend of Upstash's free 500K commands a month ([ADR 0002](0002-upstash-redis-over-rest.md)). Past them, Upstash refuses every command until the month ends. The fish take up to about 285K; everything else shares the rest, about 215K, some 7K a day ([ADR 0015](0015-one-fish-per-browser-limits-only-against-scripts.md)).

| Gap                                                     | What one network could spend                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The count per instance counted an hour (ADR 0007)       | an IPv4 address: 300 requests an hour, 7,200 a day in each instance. A refused fish costs 3 commands (the token's `SET NX`, the limits' script and its `MGET`): 21,600 a day, the rest of the month in 10 days                                                                                                |
| Health ran outside that count                           | one command each time the edge does not answer it                                                                                                                                                                                                                                                             |
| The edge's cache splits on headers it does not document | Vercel's page keys the cache on `Accept` and `Accept-Encoding` ([CDN cache](https://vercel.com/docs/caching/cdn-cache)), without saying whether it normalizes them, and the key cannot be configured ([cache keys](https://vercel.com/docs/caching/cdn-cache/purge)): each new value would reach the function |

The Vercel firewall counts per IP, and an IPv6 /64 holds billions of them; on the Hobby plan it allows one rate-limit rule, with a fixed window of 10 seconds to 10 minutes ([rate limiting](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting)).

## Decision

| Guard              | Rule                                                                                                                                                                                                                                                                                                           |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Count per instance | a UTC day, on every route, health too: 300 requests from an IPv4 address or IPv6 /64, 1500 from an IPv4 /24 or IPv6 /48 (`INSTANCE_LIMITS` in `server/rules.ts`), then 429 `too-many` until the day ends; no Redis command is spent past it                                                                    |
| `Accept`           | the list and health take none, `*/*` (curl's) or `application/json` (the page's); any other is 400 `bad-request`, like a query string                                                                                                                                                                          |
| Full counters      | the Redis store remembers a counter it found full until its window ends: it stays full, as a refused attempt counts nowhere. A refused fish then costs its token's `SET NX`, a refused report the reporter's `HMGET`: one command each, two for a fish sent with a cookie whose fish the store no longer holds |
| Firewall           | the owner's rule ([Owner setup](../operations.md#owner-setup)): `/api/` per IP, 100 requests in 10 minutes, then 429. It stops a burst at the edge, before the function runs                                                                                                                                   |

Past the limits on fish and reports, once the instance holds their counters full, a request costs one command, two at most. In one instance, one network then spends at most about 760 commands a day from an address (23K a month), 3,460 from a block (104K), the reports it passes included; the fish it makes count in the fish's own share ([API](../api.md#what-a-request-costs)).

## Consequences

- ADR 0002 is superseded in part (health's guards), ADR 0006 too (an instance keeps network hashes for the current UTC day: its first request of the next day clears them, and an instance that gets none keeps them until it stops, which Vercel does not time: it pauses an instance between requests, [pricing](https://vercel.com/docs/functions/usage-and-pricing)), and ADR 0007 (its rows "Per instance" and "Query string").
- ADR 0015's order holds for each store call. A counter an instance holds full answers for itself: if one before it, the tank's, filled meanwhile in another instance, the answer names the shorter window, and a script that comes back meets the other. A person never fills those counters.
- Each instance counts on its own, from zero when it starts: a floor, not an exact limit, as before.
- Past `networksKept` networks in a day, an instance counts only those it has seen: a new network goes uncounted until the day ends, where it was the hour before. Filling it takes some 50K networks (an address and its block each).
- A local run (`npm run dev`, `npm run preview`) counts nothing: one developer reloads all day from one address, and its memory store spends no command.
- Network hashes also stay in an instance's memory where the Redis store holds a counter full: the counter's key, until the instance's first request past its window, which ends within a UTC day; an instance that gets none keeps it until it stops ([ADR 0006](0006-ip-hash-24-hours.md)).
- `Accept-Encoding` stays open: refusing a browser's own value would refuse people. A request that gets past the cache with it is counted like any other.
- A browser that opens `/api/fish` or `/api/health` as a page sends its own `Accept`: it gets 400 only when the edge holds no answer. A preview, on 2026-12-08, answered every `Accept` from the same kept answer, unlike Vercel's page; the guard stays for the day the edge does as its page says.
- Revisit when the count refuses people (a NAT with many visits a day), or past the free tier.

## Errata

- 2026-12-08, Context, the edge's cache: "Vercel keys the cache on `Accept`" → "Vercel's page keys the cache on `Accept`": a preview answered every `Accept` from the same kept answer (`x-vercel-cache: HIT`, the same `age`)
- 2026-12-08, Consequences, a browser that opens the list or the health as a page: "gets 400" → "gets 400 only when the edge holds no answer"
- 2026-12-08, Consequences, ADR 0006's part: "for the current UTC day, never longer" → "for the current UTC day: its first request of the next day clears them, and an instance that gets none keeps them until it stops", which Vercel does not time
- 2026-12-08, Consequences, a counter the Redis store holds full: "until its window ends, a UTC day at most" → "until the instance's first count of fish or reports past its window": the store dropped an ended window only when another counter filled, now at each count
- 2026-12-08, Consequences, a counter the Redis store holds full: "until the instance's first count of fish or reports past its window" → "until the instance's first request past its window": each request now asks the store to forget first (`Store.forget`, `server/serve.ts`), as the instance's own count clears at its first request of a new day
- 2026-12-08, Decision, what a network spends: "a request costs one command, two at most. In one instance, one network then spends at most about 600 commands a day from an address (18K a month), 3000 from a block (90K)" → "once the instance holds their counters full, a request costs one command, two at most. In one instance, one network then spends at most about 760 commands a day from an address (23K a month), 3,460 from a block (104K), the reports it passes included": the sum left out the reports, up to 24 commands each, and a counter's first refusal costs 3
