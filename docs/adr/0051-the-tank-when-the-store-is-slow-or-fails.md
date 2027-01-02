# ADR 0051: The tank when the store is slow or fails

- Status: Superseded by [ADR 0072](0072-the-page-waits-for-nothing-for-ever.md), partly: the visitor's own fish, asked again
- Date: 2026-12-18
- Links: supersedes [ADR 0036](0036-the-page-arrives-from-above-the-water.md), partly, and [ADR 0039](0039-a-link-to-a-fish.md), partly; [ADR 0020](0020-command-budget-per-network.md), [ADR 0024](0024-keep-the-list-when-the-store-fails.md)

## Context

The final audit read the page with the store slow or failing (2026-12-18) and found three gaps:

- A link to a fish whose own answer (`GET /api/fish/{number}`) failed brought nothing and said nothing, though the list held that fish. The edge keeps the list through an outage ([ADR 0024](0024-keep-the-list-when-the-store-fails.md)), not a number never asked before: a fish shared just after it was made.
- The list was asked 3 times in 20 seconds, then only when the network came back: a tab left open on the error never came back by itself.
- The fish waited for `/api/me`, which reads the store and is never cached, while the edge served the list: a slow store held the whole tank back, up to `API_WAIT`, for every visitor with a fish.

Vercel Hobby's monthly CDN requests are the first limit a launch meets (the same audit), so a fix may add a few requests at most.

## Decision

| Point                    | Choice                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The linked fish's answer | lost, or, while the list holds the fish, late as the visitor's own fish may be (`EXTRA_WAIT`, below): the list's copy comes, first and held as ever. Older than the list, only its answer brings it: it is waited for as before, however long it takes. Lost and not in the list: nothing is said, as before ([ADR 0039](0039-a-link-to-a-fish.md)): the fish may swim, older than the list, and "no longer in the tank" is said only when the API answers that none swims with its number |
| The list                 | past its quick tries, asked again slowly until it comes: 2 minutes, then each wait twice the last, up to 30 (`SLOW_WAIT`, `SLOW_WAIT_MAX` in `src/tank/client/keep-loading.ts`). A try due while the page is hidden waits until it shows. A tab open on the error: about 7 tries its first hour (3 quick, then at about 2, 6, 14 and 30 minutes), 2 an hour after, none while hidden; each try is 2 or 3 requests (the list, `/api/me`, the linked number)                                 |
| The visitor's own fish   | waited for `EXTRA_WAIT` at most from the first request (`src/tank/client/client.ts`), or until the list and the page ready to cast the fish are in: an answer in by then always counts. Later, the fish come without it, and the same request, once answered, brings it in as theirs (`meLater`): no request more                                                                                                                                                                          |

## Consequences

- A shared link works through an outage when its fish is among the latest `LIST_SIZE`. A linked fish in the list never holds the tank back: its late answer is dropped, no request more. One older than the list still holds it back until its answer comes, as before: a cold function or a slow store delays the first fish, but the link always brings its fish.
- The own fish, late, comes in after the first cast, as one made in another tab does, not alone before it ([ADR 0036](0036-the-page-arrives-from-above-the-water.md)). A link to it, its answer late, brings it as anyone's, or says it missing while reports hide it; once it joins as theirs, the link and its line are let go, as when `/api/me` fails.
- Tests: `src/tank/client/client.test.ts` (a late `/api/me`; a late linked fish in the list, or older and waited for), `src/tank/client/keep-loading.test.ts` (asked slowly), `e2e/tank-fish-link.spec.ts` (the list's copy, nothing said without it).

## Errata

- 2027-01-02, Decision and Consequences: `src/tank/keep-loading.ts`, `src/tank/client.ts`, `src/tank/client.test.ts`, `src/tank/keep-loading.test.ts` → `src/tank/client/keep-loading.ts`, `src/tank/client/client.ts`, `src/tank/client/client.test.ts`, `src/tank/client/keep-loading.test.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
