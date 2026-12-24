# ADR 0074: New fish come in as they are made

- Status: Accepted
- Date: 2026-12-24
- Links: [ADR 0002](0002-upstash-redis-over-rest.md), [ADR 0018](0018-tank-engine.md), [ADR 0042](0042-fish-come-and-go-their-ways.md)

## Context

The page asked for the list once. A fish made by someone else while the tank was open showed at the next visit only, though the tank's one promise is that all the visitors' fish swim together. A fish hidden since, or a link taken off, stayed on every open page until it was reloaded.

## Decision

| Point               | Choice                                                                                                                                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| How                 | ask for the list again, `GET /api/fish`, which the edge already keeps: nothing new on the server (`src/tank/news.ts`)                                                                                                          |
| When                | 60 to 120 seconds after the last answer, drawn each time (`NEWS_WAIT`); back on the tab later than that, at once. After a failure, twice as long, and nothing is said: the fish swim on                                        |
| Only while watched  | from the tank's frames, which stop when the page is hidden, the tank off screen or held still; not while the list of fish is open, which shows who swims; not past `ALONE_AFTER` without a move, a press or a key              |
| A fish made since   | comes in its way, as a swapped one does, on the middle plane, its name under it for a few seconds; one after the other, the last three at most (`MADE` in `src/tank/world/school.ts`), the others waiting for a swap           |
| Its place           | that of a fish nobody looks at, never the visitor's own nor the owner's, as when the visitor's own comes in                                                                                                                    |
| A fish gone since   | goes its way out, another in its place. Known by its number, between the first and the last of the list: an older fish may only have left the list, a newer one be missing from a copy the edge still kept. The one held stays |
| Links changed since | shown as they are now                                                                                                                                                                                                          |

Not chosen:

- An open connection (server-sent events, WebSocket): a function awake for each visitor, and the store asked in a loop.
- An address with the last number only: one more route, and a second request each time there is news.
- A faster pace: the edge keeps a list 15 to 60 seconds, and each request counts on the free plan.

## Consequences

- One request more for each minute or two someone watches; the store sees none of those the edge answers, and at most four a minute from each region ([API](../api.md)).
- A fish the owner hides, or a link he takes off, leaves the pages open and watched within about three minutes, not at the next visit.
- In a small tank, where all swim, a screen reader hears the new count: it is a status line, as when the owner's fish comes.
- The pause and reduced motion keep the tank as it is, as they do for swaps.
- Tests: `src/tank/news.test.ts` (when it is asked for), `src/tank/world/school.test.ts` (who comes and goes), `e2e/tank-news.spec.ts`.
