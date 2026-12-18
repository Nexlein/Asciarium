# ADR 0053: Signs the store outgrows its plan

- Status: Accepted
- Date: 2026-12-18
- Links: supersedes [ADR 0043](0043-search-by-link.md) and [ADR 0002](0002-upstash-redis-over-rest.md), partly; [ADR 0004](0004-moderation.md), [ADR 0052](0052-the-backup-reads-the-tank-by-pages-and-keeps-old-names.md)

## Context

- Health reads one key, whether something waits for the owner ([ADR 0002](0002-upstash-redis-over-rest.md), [ADR 0004](0004-moderation.md)). At its plan's data size, 256 MB on Free ([pricing](https://upstash.com/docs/redis/overall/pricing)), Upstash may refuse writes with `ERR DB capacity quota exceeded`, while reads and deletes still answer ([capacity](https://upstash.com/docs/redis/troubleshooting/db_capacity_quota_exceeded)). Every new fish, report and change of links then answers 503, and health still says `ok`.
- An audit on 2026-12-18 (axis N) estimated 110 to 180 MB a year at the tank's cap: the database would be full in one and a half to two and a half years. A write in health would cost a command each time the edge misses; the store already sees each refused write.
- The search reads every swimming fish each time ([ADR 0043](0043-search-by-link.md)): fine for thousands, with an index by link "past some tens of thousands", but no number and no check said when. Upstash documents no time or memory limit for a script, so a search failing could be the first sign.

## Decision

| Point            | Choice                                                                                                                                                                                                                                                                     |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A full database  | the Redis store remembers when it last saw Upstash refuse a write for the data size, on a command or on the whole request. For `WRITES_REFUSED_SHOWN_MS` after it (`server/rules.ts`, a day), health answers 503 `{ "status": "full" }`, before its read and at no command |
| The uptime check | its job "Production answers" passes only `ok` and `moderation`, so it fails and prints `/api/health: {"status":"full"}`: GitHub mails the owner, as for any outage. The workflow needs no change                                                                           |
| Its reach        | the instance that saw the refusal: one started since, or one that saw no write, says `ok`. Production usually keeps one instance warm (`server/router.ts`), but Vercel may run several, and each visitor's refused write tells the one it reaches                          |
| The search       | the owner's monthly export prints how many fish swim ([ADR 0052](0052-the-backup-reads-the-tank-by-pages-and-keeps-old-names.md)). Past 20,000 swimming fish, about 5 to 8 MB of JSON read by each search, the index by link of ADR 0043 comes before the next month       |

## Consequences

- Health costs what it did: one command each time the edge misses, none when it says `full`. Its 503 is kept by no cache, so the next uptime run sees it.
- The alert lasts up to a day after the last refused write, also once the plan is raised; a write that passes does not clear it.
- A quiet tank may refuse no write for a while, so health may say `ok` on a full database until a visitor tries; Upstash's console shows the data size.
- ADR 0043 is superseded in part: when the index by link comes. ADR 0002 too: while health says `full`, it answers before its read, so for that day it shows neither a dead store nor moderation; the uptime check fails all the same.
- Revisit if Upstash documents its script limits, or the fish move to a paid plan.
