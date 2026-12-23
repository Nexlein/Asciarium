# ADR 0023: Past the networks an instance keeps, the new ones share one count

- Status: Accepted
- Date: 2026-12-08
- Links: [#57](https://github.com/Nexlein/Asciarium/pull/57), [ADR 0020](0020-command-budget-per-network.md)

## Context

The fourth audit, on 2026-12-08, found a way past [ADR 0020](0020-command-budget-per-network.md)'s count per instance. Past `networksKept` keys in a UTC day (`INSTANCE_LIMITS` in `server/rules.ts`), an instance counted only the networks it had seen: a new one went uncounted until the day ended.

| Step            | What it takes                                                                                                                                                                          |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fill the map    | 100K keys: a block and each of its addresses take one, and a block passes 1500 requests a day. About 67 IPv6 /48s, each through 1500 of its /64s, one request each: some 100K requests |
| Pay for it      | nothing in commands: `GET /api/form-token` makes no Redis call, and it counts like any route                                                                                           |
| Then, uncounted | every new /64 and /48, on every route, until the UTC day ends: ADR 0020's bound on commands no longer holds in that instance                                                           |

## Decision

| Point           | Choice                                                                                                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A new network   | past `networksKept` keys, the networks the instance has not seen share one count, as large as a block's day (`perBlockDay`), then 429 `too-many` until the day ends (`server/instance-limit.ts`) |
| A known network | keeps its own count; a new address in a known block counts on its block and on the shared count                                                                                                  |
| One request     | counts once on the shared count, even when its address and its block are both new                                                                                                                |

## Consequences

- ADR 0020 is superseded in part: its consequence on the networks past `networksKept`. Filling the map now buys one block's day, as any block gets.
- The price: once one script fills the map, people whose networks the instance has not seen share that one count until the UTC day ends, in that instance only; other instances, and the next day, count as before.
- The memory stays bounded: one key more, at most.
- Revisit if the map fills in real traffic (some 50K networks in a day in one instance), or past the free tier.

## Errata

- 2026-12-08, Links: "[ADR 0020](0020-command-budget-per-network.md)" → "[#57](https://github.com/Nexlein/Asciarium/pull/57), [ADR 0020](0020-command-budget-per-network.md)": the pull request that made it
