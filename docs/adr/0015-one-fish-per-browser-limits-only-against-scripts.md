# ADR 0015: One fish per browser; limits only against scripts

- Status: Superseded by [ADR 0020](0020-command-budget-per-network.md), partly: what guards refused attempts and reads, and the order for a counter an instance holds full
- Date: 2026-12-06
- Links: [#17](https://github.com/Nexlein/Asciarium/pull/17)

## Context

An audit of the API, on 2026-12-06, asked three things of the owner:

- whether a stronger identity than the signed cookie of [ADR 0003](0003-one-fish-per-browser-signed-cookie.md) should hold the one-fish rule;
- what the limits of [ADR 0007](0007-no-captcha.md) are for, and whether the tank's cap, 300 new fish a day, fits them;
- in which order the counters answer: the tank's came last, so a visitor whose hour and the tank were both full was told to wait the hour, then met `tank-full`.

| Option                                            | Verdict                                                                   |
| ------------------------------------------------- | ------------------------------------------------------------------------- |
| Signed cookie set by the server (ADR 0003)        | kept                                                                      |
| An account (GitHub sign-in or our own), an e-mail | refused for now: friction, many visitors have none, one person holds many |
| An IP as identity                                 | refused: a campus, an office or a mobile network shares one IP            |
| Device fingerprinting                             | refused: tracking, needs consent, against the spirit of the site          |

None of them proves a person: one person can hold many identities ([The Sybil Attack](https://www.microsoft.com/en-us/research/publication/the-sybil-attack/), Douceur, 2002).

## Decision

| Point  | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule   | one fish per browser, held by the signed cookie of ADR 0003                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Limits | the limits per network and the tank's cap are guards against scripts, never a limit a person meets                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Tank   | 500 new fish per UTC day (300 in ADR 0007), a brake against scripts. The fish themselves take at most about 285K of the free 500K commands a month ([ADR 0002](0002-upstash-redis-over-rest.md)): 500 fish × at most 19 commands × 30 days. Everything else must fit in the remaining 215K or so: attempts refused past the cap (about 3 commands each: the token's `SET NX`, then the limits' script, `EVAL` and its `MGET`), the list's revalidations, `/api/me`, health. This cap does not guard those: the Vercel firewall rule per IP and the count per instance do ([ADR 0007](0007-no-captcha.md)). No launch peak near the cap is expected |
| Order  | when several counters are full, the tank answers first, then the days, then the hours: a visitor never waits an hour to meet a full tank                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

## Consequences

- ADR 0003 and ADR 0007 are superseded in part: the rule's reasons, the tank's cap and the counters' order are here; the rest of both holds.
- `LIMITS.tankPerDay` in `server/rules.ts` and the order in `limitFish` (`server/limits.ts`) point here.
- Clearing cookies or switching browsers gets around the rule: it holds per browser, not per person.
- If the tank fills on a day without a script, the cap is revisited here first: the sum above says what the fish alone take, and the month's actual commands (Upstash console) say what is left.
- Later idea, noted only: sign-in to make a fish.
