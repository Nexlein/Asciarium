# ADR 0006: Visitors' IPs only as keyed hashes, 24 hours at most; no analytics

- Status: Accepted
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/aquarium/pull/1)

## Context

Rate limits and reports need to tell visitors apart. An IP address is personal data, and so is its hash: pseudonymised data stays personal data ([GDPR, recital 26](https://eur-lex.europa.eu/eli/reg/2016/679/oj)).

## Decision

| Data               | Where                 | How long                    |
| ------------------ | --------------------- | --------------------------- |
| The fish           | Redis                 | until deleted               |
| IP                 | nowhere in clear      |                             |
| HMAC of the IP     | Redis, limit counters | 24 hours at most (expiry)   |
| My fish (cookie)   | the visitor's browser | 400 days, renewed per visit |
| Theme, pause, lang | the visitor's browser | until they clear it         |

- The HMAC key is a secret in Vercel's settings, never in the repo.
- No analytics and no tracking cookie.

## Consequences

- The legal page (nexlein.dev) gets an aquarium section: what is stored, why (legitimate interest, GDPR Art. 6(1)(f)), for how long, Upstash as processor, how to have a fish removed.
- Upstash's data processing terms: to check when the database is created.
