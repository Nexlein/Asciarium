# ADR 0002: Upstash Redis in the EU, called over REST with fetch

- Status: Superseded by [ADR 0020](0020-command-budget-per-network.md), partly: health's guards; by [ADR 0024](0024-keep-the-list-when-the-store-fails.md), partly: the list's cache; by [ADR 0053](0053-signs-the-store-outgrows-its-plan.md), partly: health's `full`, answered before its read
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/Asciarium/pull/1)

## Context

Fish are shared: they need a server-side store. Three free tiers, as of 2026-12-05:

| Store         | Free tier                                        | Cold start                           | Lock-in                                           |
| ------------- | ------------------------------------------------ | ------------------------------------ | ------------------------------------------------- |
| Upstash Redis | 500K commands/month, 256 MB, 1 database          | none (HTTP)                          | low: plain Redis commands                         |
| Neon Postgres | 100 CU-hours/month, 1 GB per project             | wakes after 5 min idle, a few 100 ms | low: plain Postgres                               |
| Turso         | 5 GB, 500M rows read, 10M rows written per month | low                                  | medium: its site announces it is joining Supabase |

Sources: [Upstash pricing](https://upstash.com/docs/redis/overall/pricing), [Neon limits](https://neon.com/docs/introduction/limits), [Turso pricing](https://turso.tech/pricing).

## Decision

- Upstash Redis, created from the Vercel Marketplace, region EU (Frankfurt), connected to Production only ([ADR 0011](0011-environments-and-local-api.md)).
- Called with `fetch` on its REST API: no client library, no runtime dependency.
- Fish in one sorted set by their number ([ADR 0012](0012-fish-numbers.md)); limits as fixed-window counters (`INCR`, `EXPIRE` on the first hit), all of a request's in one script that adds to every one or, when one is full, to none: a refused attempt costs 2 commands and counts nothing.
- The fish list returns the latest 60 fish (the page shows fewer on small screens), sends no cookie, and is cached at the edge with `s-maxage=15, stale-while-revalidate=45`: Redis mostly sees additions. Its maker sees a new fish at once, other visitors within about a minute.

## Consequences

- Free plan, chosen in Vercel when the store was created (2026-12-05); a paid plan would be a change made there (Storage → the database → Change Configuration), billed through Vercel. Past 500K commands a month, Upstash refuses commands (`ERR max requests limit exceeded`) and bills nothing ([limit](https://upstash.com/docs/redis/troubleshooting/max_requests_limit), [billing](https://upstash.com/docs/redis/overall/billing)).
- A free database that gets no request for about 30 days is deleted, after a warning email and a backup ([FAQ](https://upstash.com/docs/redis/help/faq)): `/api/health` reads Redis (since step 1b; in production once it is released), so the uptime check keeps it awake on its schedule (`.github/workflows/uptime.yml`).
- Running out of commands would stop the site until the month ends: every check that needs no Redis runs first, and a Vercel firewall rule caps `/api/` per IP ([ADR 0007](0007-no-captcha.md)).
- Tests, previews and local runs use an in-memory store behind the same interface. Both stores pass the same contract tests; the Redis one runs them against a real Redis behind SRH, the open-source stand-in for Upstash's REST API, in CI and with `npm run test:redis` ([checks](../checks.md#local)).
- `/api/health` also reads Redis (whether something waits for the owner, [ADR 0004](0004-moderation.md)), so the uptime check sees a dead store. It is cached at the edge for 5 minutes (`s-maxage=300`) and refuses query strings and an `Authorization` header (with it, the edge never answers from its cache), like the list: a bot cannot spend Redis commands through it. The routes that do reach Redis count each network in their instance first ([ADR 0007](0007-no-captcha.md)).
- The owner creates the database; Claude never signs up for a service.

## Errata

- 2026-12-06, Consequences, the idle database: "once `/api/health` pings Redis (step 1b)" → "`/api/health` reads Redis (since step 1b; in production once it is released)"
- 2026-12-06, Consequences, the health route: "will also ping Redis" → "also reads Redis (whether something waits for the owner)"
- 2026-12-08, Consequences, the idle database: "left idle for 30 days is archived ([billing](https://upstash.com/docs/redis/overall/billing))" → "that gets no request for about 30 days is deleted, after a warning email and a backup ([FAQ](https://upstash.com/docs/redis/help/faq))": the billing page no longer says it, the FAQ does
