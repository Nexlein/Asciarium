# ADR 0006: Visitors' IPs only as keyed hashes, 24 hours at most; no analytics

- Status: Superseded by [ADR 0020](0020-command-budget-per-network.md), partly: how long an instance keeps its count; and by [ADR 0044](0044-asciarium-s-own-legal-page.md), partly: where the legal page lives
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/Asciarium/pull/1)

## Context

Limits and reports need to tell visitors apart. An IP address is personal data, and so is its hash: pseudonymised data stays personal data ([GDPR, recital 26](https://eur-lex.europa.eu/eli/reg/2016/679/oj)).

## Decision

| Data                   | Where                                                                                                            | How long                                                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| The fish               | Redis                                                                                                            | until deleted                                                                                                              |
| IP in clear            | never stored by Asciarium                                                                                        |                                                                                                                            |
| HMAC of the network    | Redis: limit counters, reports                                                                                   | 24 hours at most (expiry)                                                                                                  |
| HMAC of the network    | a function instance's memory: its count per network (`server/instance-limit.ts`, [ADR 0007](0007-no-captcha.md)) | the current UTC hour: the first request of the next hour clears them; an instance that gets none keeps them until it stops |
| Reports                | Redis: the reporter's fish id and network hash                                                                   | 24 hours, each report expiring on its own; a fish waiting for the owner keeps only that mark                               |
| My fish (cookie)       | the visitor's browser                                                                                            | 400 days, renewed per visit                                                                                                |
| Theme, pause, language | the visitor's browser                                                                                            | until they clear it                                                                                                        |

- The IP comes from `x-vercel-forwarded-for`, which Vercel sets; a client-sent `x-forwarded-for` is never parsed ([Vercel](https://vercel.com/docs/headers/request-headers)).
- The hash key (`ASCIARIUM_IP_KEY`) is mixed with the UTC date: hashes from two days cannot be linked. Counters use fixed windows on UTC hours and days, so the key changes on a window edge; the 24-hour report window checks a reporter against both today's and yesterday's hash.
- No analytics and no tracking cookie.

## Consequences

- Vercel also sees IPs, as host: in its request logs, kept by Vercel. Upstash is a processor for the hashes.
- The legal page of nexlein.dev gets an Asciarium section ([legal.html#asciarium](https://nexlein.dev/legal.html#asciarium), made in the portfolio and live before the API goes public, [owner setup](../operations.md#owner-setup)): what is stored, why (legitimate interest, GDPR Art. 6(1)(f)), for how long, Vercel and Upstash, how to have a fish removed.
- Upstash's data processing terms, checked when the database was created (2026-12-05): its [DPA](https://upstash.com/static/trust/dpa.pdf) has a European annex for the GDPR, with Standard Contractual Clauses and the EU-US Data Privacy Framework for transfers ([compliance](https://upstash.com/docs/common/help/compliance)). The database itself is in Frankfurt.

## Errata

- 2026-12-06, Decision, the table: no row for the count per instance → a row: keyed network hashes in a function instance's memory, for the current UTC hour
- 2026-12-06, Consequences, the legal page: "gets an Asciarium section" → "gets an Asciarium section (legal.html#asciarium, made in the portfolio and live before the API goes public)"
