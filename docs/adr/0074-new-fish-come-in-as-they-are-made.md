# ADR 0074: New fish come in as they are made

- Status: Accepted
- Date: 2026-12-24
- Links: [ADR 0002](0002-upstash-redis-over-rest.md), [ADR 0018](0018-tank-engine.md), [ADR 0042](0042-fish-come-and-go-their-ways.md)

## Context

The page asked for the list once. A fish made by someone else while the tank was open showed at the next visit only, though the tank's one promise is that all the visitors' fish swim together. A fish hidden since, or a link taken off, stayed on every open page until it was reloaded.

## Decision

| Point              | Choice                                                                                                                                                                                                                                                                                                                                                               |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| How                | ask for the list again, `GET /api/fish`, which the edge already keeps: nothing new on the server (`src/tank/client/news.ts`)                                                                                                                                                                                                                                         |
| When               | 90 to 180 seconds after the last answer, drawn each time (`NEWS_WAIT`): longer than the edge keeps a list (`LIST_CACHE`), so none is older than the one before it, but for the owner's fish, which the server keeps five minutes (`OWNERS_KEPT_MS`); back on the tab later than that, at once. After a failure, twice as long, and nothing is said: the fish swim on |
| Only while watched | from the tank's frames, which stop when the page is hidden, the tank off screen or held still; not while the list of fish is open, which shows who swims; not past `ALONE_AFTER` without a move, a press or a key                                                                                                                                                    |
| A fish made since  | comes in its way, as a swapped one does, on the middle plane, its name under it for a few seconds; one after the other, the last three at most (`MADE` in `src/tank/world/school/school.ts`), the others waiting for a swap, or for a place where the tank has room                                                                                                  |
| Its place          | that of a fish nobody looks at, never the visitor's own nor the owner's, as when the visitor's own comes in                                                                                                                                                                                                                                                          |
| A fish gone since  | goes its way out, another in its place. Known by its number: one older than a full list (`LIST_SIZE`) may only have left it, one newer than the lists before it came by a link or a search, and both stay, as the one held does and, until the next list, one still fading in                                                                                        |
| The newest         | the first of the list, however the one before went, but for the visitor's own fish while reports hide it: marked at once if it swims, else it comes in as a fish made since does                                                                                                                                                                                     |
| Changed since      | its links and its name are shown as they are now, on the card open too, and under the owner's fish. One whose number was swapped with the owner's (`moderate -- swap`) is drawn another way: it goes its way out, and comes back as it is now, the owner's at its next visit, any other if the list still holds it                                                   |

Not chosen:

- An open connection (server-sent events, WebSocket): a function awake for each visitor, and the store asked in a loop.
- An address with the last number only: one more route, and a second request each time there is news.
- A faster pace: the edge keeps a list 15 to 60 seconds, and each request counts on the free plan.

## Consequences

- One request more for each two minutes or so someone watches; the store sees none of those the edge answers, and at most four a minute from each region ([API](../api.md)).
- They count against the limits of one address ([ADR 0020](0020-command-budget-per-network.md)): the firewall's 100 requests in 10 minutes hold some 20 people watching at once behind it, an instance's 300 a day some ten hours of one. Past them the list is refused, the fish swim on, but so is a new fish: revisit the pace, or count the list apart, if that ever happens.
- A page older than the site, which cannot read a fish made since, keeps its fish as they are until it is reloaded (`loadNews` in `src/tank/client/client.ts`).
- After an outage of the store, an edge that still answers with an old list may send a fish out that swims still: a swap brings it back.
- A fish the owner hides, or a link he takes off, leaves the pages open and watched within about four minutes, not at the next visit.
- In a small tank, where all swim, a screen reader hears the new count: it is a status line, as when the owner's fish comes.
- The pause and reduced motion keep the tank as it is, as they do for swaps.
- Tests: `src/tank/client/news.test.ts` (when it is asked for), `src/tank/world/school/school.test.ts` (who comes and goes), `e2e/tank-news.spec.ts`.

## Errata

- 2027-01-02, Decision and Consequences: `src/tank/news.ts`, `src/tank/world/school.ts`, `src/tank/client.ts`, `src/tank/news.test.ts`, `src/tank/world/school.test.ts` → `src/tank/client/news.ts`, `src/tank/world/school/school.ts`, `src/tank/client/client.ts`, `src/tank/client/news.test.ts`, `src/tank/world/school/school.test.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
