# ADR 0051: The tank when the store is slow or fails

- Status: Accepted
- Date: 2026-12-18
- Links: [ADR 0020](0020-command-budget-per-network.md), [ADR 0024](0024-keep-the-list-when-the-store-fails.md), [ADR 0036](0036-the-page-arrives-from-above-the-water.md), [ADR 0039](0039-a-link-to-a-fish.md)

## Context

The final audit read the page with the store slow or failing (2026-12-18) and found three gaps:

- A link to a fish whose own answer (`GET /api/fish/{number}`) failed brought nothing and said nothing, though the list held that fish. The edge keeps the list through an outage ([ADR 0024](0024-keep-the-list-when-the-store-fails.md)), not a number never asked before: a fish shared just after it was made.
- The list was asked 3 times in 20 seconds, then only when the network came back: a tab left open on the error never came back by itself.
- The fish waited for `/api/me`, which reads the store and is never cached, while the edge served the list: a slow store held the whole tank back, up to `API_WAIT`, for every visitor with a fish.

Vercel Hobby's monthly CDN requests are the first limit a launch meets (the same audit), so a fix may add a few requests at most.

## Decision

| Point                    | Choice                                                                                                                                                                                                                                                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The linked fish's answer | lost: the list's copy comes, first and held as ever. Not in the list either: the line says "Fish #42 is no longer in the tank.", as for a fish that swims no more. This replaces "an answer that cannot be had says nothing" ([ADR 0039](0039-a-link-to-a-fish.md))                                                 |
| The list                 | past its quick tries, asked again slowly until it comes: 2 minutes, then each wait twice the last, up to 30 (`SLOW_WAIT`, `SLOW_WAIT_MAX` in `src/tank/keep-loading.ts`). A try due while the page is hidden waits until it shows. A tab open on the error: 5 requests its first hour, 2 an hour after, none hidden |
| The visitor's own fish   | waited for `ME_WAIT` at most from the first request (`src/tank/client.ts`), or as long as the list takes. Later, the fish come without it, and the same request, once answered, brings it in as theirs (`meLater`): no request more                                                                                 |

## Consequences

- A shared link works through an outage when its fish is among the latest `LIST_SIZE`.
- The missing line may be said of a fish that swims but is older than the list, while its answer cannot be had: the page cannot tell them apart, and a line beats silence for a visitor who came for that fish.
- The own fish, late, comes in after the first cast, as one made in another tab does, not alone before it ([ADR 0036](0036-the-page-arrives-from-above-the-water.md)). A link to it, its answer late, brings it as anyone's, or says it missing while reports hide it; once it joins as theirs, the link and its line are let go, as when `/api/me` fails.
- Tests: `src/tank/client.test.ts` (a late `/api/me`), `src/tank/keep-loading.test.ts` (asked slowly), `e2e/tank-fish-link.spec.ts` (the list's copy, missing).
