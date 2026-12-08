# ADR 0021: Reports count per block too

- Status: Accepted
- Date: 2026-12-08
- Links: [#47](https://github.com/Nexlein/Asciarium/pull/47), [ADR 0020](0020-command-budget-per-network.md)

## Context

A review of the third audit's fixes, on 2026-12-08, found a gap in [ADR 0020](0020-command-budget-per-network.md)'s bound. Reports had a limit per address only, 10 a day from an IPv4 address or an IPv6 /64 ([ADR 0007](0007-no-captcha.md)). A script with one fish a day old, moving through the /64s of one /48, passes 10 reports a day from each: up to the block's 1500 requests a day in each instance. A report that passes costs the reporter's `HMGET`, the counters' script and the report's script, up to about 22 commands counting each call inside the scripts. That is over 30K commands a day from one block, against the 3000 ADR 0020 counts on and the some 7K a day the fish leave for everything else.

## Decision

| Point | Choice                                                                                                                                        |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Limit | 30 reports a UTC day from an IPv4 /24 or an IPv6 /48 (`LIMITS.reportsPerBlock` in `server/rules.ts`), next to the 10 from an address          |
| Count | in the same call as the address's, both or neither (`limitReports` in `server/limits.ts`): a refused report counts nowhere, as a refused fish |

## Consequences

- ADR 0007 is superseded in part: its "Reports" row gains the block.
- ADR 0020's bound holds: past the limits, a report costs the reporter's `HMGET`, one command; the reports a block passes, 30 at most, take up to about 720 commands a day (each up to about 24 now that the counters' script counts two keys).
- The price: a script on a shared block (a carrier's NAT, an office) can spend its 30 and leave the people there unable to report until the UTC day ends. Hiding a fish takes 3 reports from 3 blocks anyway ([ADR 0004](0004-moderation.md)), and the legal page's e-mail still reaches the owner.
- Revisit if real reports from one block reach it.

## Errata

- 2026-12-08, Links: "[ADR 0020](0020-command-budget-per-network.md)" → "[#47](https://github.com/Nexlein/Asciarium/pull/47), [ADR 0020](0020-command-budget-per-network.md)": the pull request that made it
