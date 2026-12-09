# ADR 0024: The edge keeps the last list while the store fails

- Status: Accepted
- Date: 2026-12-09
- Links: [ADR 0002](0002-upstash-redis-over-rest.md), [ADR 0020](0020-command-budget-per-network.md)

## Context

The fifth audit, on 2026-12-08, found that the tank empties for everyone when Upstash fails. The list was kept at the edge for 15 seconds, then 45 more while the next one was fetched ([ADR 0002](0002-upstash-redis-over-rest.md)). Once Upstash stops answering, or the month's 500K commands run out and it refuses every command until the month ends, `GET /api/fish` answers 503: about a minute later, every visitor sees "The fish could not be loaded", though the edge held a good list.

Vercel's CDN honours `stale-if-error` from a function's `Cache-Control`: it serves the copy it holds when the function answers an error ([Vercel](https://vercel.com/docs/caching/cdn-cache)).

## Decision

`LIST_CACHE` (`server/rules.ts`) adds `stale-if-error=86400`: while the store fails, the edge serves the last list it held, up to a day. Health keeps `HEALTH_CACHE` as it is, so the uptime check still fails during an outage.

## Consequences

- During an outage the fish keep swimming, as they were when the edge last fetched the list, a fish hidden since then too, until the store answers again; a new fish cannot be made, and the maker says so.
- A list a day old at most: past that, or in a region whose edge held no copy, the page says the fish could not be loaded, as before.
- Revisit if Vercel stops honouring the directive, or if a plan without the monthly cap makes outages from the budget moot.

## Errata

- 2026-12-09, Consequences, the outage: "as they were when it began" → "as they were when the edge last fetched the list, a fish hidden since then too, until the store answers again": the edge's copy predates the hide
