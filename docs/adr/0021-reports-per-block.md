# ADR 0021: Reports count per block too

- Status: Accepted
- Date: 2026-12-08
- Links: [ADR 0020](0020-command-budget-per-network.md)

## Context

A review of the third audit's fixes, on 2026-12-08, found a gap in [ADR 0020](0020-command-budget-per-network.md)'s bound. Reports had a limit per address only, 10 a day from an IPv4 address or an IPv6 /64 ([ADR 0007](0007-no-captcha.md)). A script with one fish a day old, moving through the /64s of one /48, passes 10 reports a day from each: up to the block's 1500 requests a day in each instance. A report that passes costs the reporter's `HMGET`, the counters' script and the report's script, up to about 19 commands counting each call inside the scripts. That is near 30K commands a day from one block, against the 3000 ADR 0020 counts on and the some 7K a day the fish leave for everything else.

## Decision

| Point | Choice                                                                                                                                        |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Limit | 30 reports a UTC day from an IPv4 /24 or an IPv6 /48 (`LIMITS.reportsPerBlock` in `server/rules.ts`), next to the 10 from an address          |
| Count | in the same call as the address's, both or neither (`limitReports` in `server/limits.ts`): a refused report counts nowhere, as a refused fish |

## Consequences

- ADR 0007 is superseded in part: its "Reports" row gains the block.
- ADR 0020's bound holds: past the limits, a report costs the reporter's `HMGET`, one command; the reports a block passes take about 600 commands a day at most, 30 of them.
- A person never meets it: three addresses' worth of reports a day from one office or one carrier's block, where hiding a fish takes 3 reports from 3 blocks ([ADR 0004](0004-moderation.md)).
- Revisit if real reports from one block reach it.
