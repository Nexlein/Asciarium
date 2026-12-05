# ADR 0002: Upstash Redis in the EU, called over REST with fetch

- Status: Accepted
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/aquarium/pull/1)

## Context

Fish are shared: they need a server-side store. The owner compared three free tiers on 2026-12-05:

| Store         | Free tier                                        | Cold start                           | Lock-in                            |
| ------------- | ------------------------------------------------ | ------------------------------------ | ---------------------------------- |
| Upstash Redis | 500K commands/month, 256 MB, 1 database          | none (HTTP)                          | low: plain Redis commands          |
| Neon Postgres | 100 CU-hours/month, 1 GB per project             | wakes after 5 min idle, a few 100 ms | low: plain Postgres                |
| Turso         | 5 GB, 500M rows read, 10M rows written per month | low                                  | medium: announced move to Supabase |

Sources: [Upstash pricing](https://upstash.com/docs/redis/overall/pricing), [Neon limits](https://neon.com/docs/introduction/limits), [Turso pricing](https://turso.tech/pricing).

## Decision

- Upstash Redis, created from the Vercel Marketplace, region EU (Frankfurt).
- Called with `fetch` on its REST API: no client library, no runtime dependency.
- Fish in one sorted set by date; rate limits as counters that expire on their own.
- The fish list is cached a few seconds at the edge, so Redis mostly sees additions.

## Consequences

- Cost: 0 €. With no card on file, going over the free tier blocks requests; it never bills.
- Tests run against an in-memory store behind the same interface: no network, no account.
- The owner creates the database; Claude never signs up for a service.
- Revisit if the free tier gets tight, or if queries need more than sets and counters.
