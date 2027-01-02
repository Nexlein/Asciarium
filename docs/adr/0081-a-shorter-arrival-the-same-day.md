# ADR 0081: A shorter arrival the same day

- Status: Accepted
- Date: 2026-12-30
- Links: [ADR 0036](0036-the-page-arrives-from-above-the-water.md), [ADR 0044](0044-asciarium-s-own-legal-page.md), [ADR 0040](0040-a-hint-for-a-first-visit.md)

## Context

The page played its whole arrival each time it loaded: three to four seconds before the words can be read, on a reload and a change of language too. ADR 0036 said to look again if it tired those who come back. The owner took this plan on 2026-12-30, and asked that no two arrivals be alike.

## Decision

In full the first time each day, short after that. Weighed and left: in full once ever (the sky changes with the hour, the moon and the weather, and is worth another look), and nothing at all once seen (the tank would open with a jump).

| Point                | Choice                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The two lengths      | the same arrival with other ranges (`full` and `short` of `DESCENT`, in `src/tank/world/ways/descent.ts`)                                                                                                                                                                                                                                                                                                                   |
| Seen                 | it arrived with the page in sight, played out or cut short by the visitor; not a tab behind, nor a page left on its way down, nor a tank held still                                                                                                                                                                                                                                                                         |
| Kept                 | the visitor's day, in this browser only (`localStorage`, key `tank-arrived`), named on the legal page. Storage blocked: in full each time                                                                                                                                                                                                                                                                                   |
| Who shortens it      | the script, as it takes the camera over: within half a second of the first paint on a later visit, on a slow phone too. A script so late that the camera is on its way lets it go on in full                                                                                                                                                                                                                                |
| How high it starts   | drawn by the head script, one range for both lengths (`--dive` in `src/styles/descent.css`). WebKit always paints before the page's own script runs, and a slow machine may: drawn by that script, the height would be the same on every iPhone, or the sky would jump                                                                                                                                                      |
| A reload             | plays from the top of the page, as any visit: Chromium puts the page back by a part of it, which was moving, so it scrolled the page and landed it. The page gives it no part to go by (`overflow-anchor`)                                                                                                                                                                                                                  |
| Drawn anew each time | how high the camera starts, how long it holds and sinks; how much the sea sways; the flash and where it is brightest; how many bubbles, how large as a whole, how fast, in a narrow column or right across; when, how fast and from where the words, their buttons and the bar come in, in any order                                                                                                                        |
| The first fish       | a favourite way in for each visit, so on one most fall from the sky and on another most rise from the floor; one pace for them all. Never past a wall, alone or in a school: slow to be seen, it would leave the water empty for seconds. Due before the list came, a fall starts as long after it, or they would all fall together; with no sky left by then, the fish dives from the surface, once the camera is under it |

| Seconds from the first paint, in Chromium                                    | In full, before | In full    | Short      |
| ---------------------------------------------------------------------------- | --------------- | ---------- | ---------- |
| The words, their buttons and the bar are in (by the ranges)                  | 3.2 to 3.9      | 2.9 to 4.2 | 1.1 to 1.9 |
| Three fish show, wide screen: the middle visit of 20 to 100, and the slowest | 2.7, 4.2        | 2.9, 4.0   | 0.6, 2.0   |
| Three fish show, phone: the middle visit, and the slowest                    | 3.5, 6.3        | 3.5, 4.5   | 1.5, 2.2   |

Short on a wide screen, three show near 0.5 s when fish already fall as the page opens, near 1.5 s otherwise.

## Consequences

- Every time in `src/styles/descent.css` is a share of the camera's, so a third length is its ranges in `DESCENT` and when it plays in `src/tank/tank.ts`.
- A fish swapped in during the visit comes as before, each way as likely as `ENTRY.ways` has it: the favourite is the first cast's.
- Tests: `src/tank/arrived-today.test.ts` (the day, storage blocked), `src/tank/world/ways/descent.test.ts` (both lengths' ranges, the favourite, a late script), `src/tank/arrivals.test.ts` (a late list), `vite-plugins/head.test.ts` (the height), `e2e/tank-descent.spec.ts` (in full, then short in either language, in full the next day; a page left or behind not counted; a reload; a late script; two visits unlike).
- Revisit if even the short one tires, or if a visitor misses the sky: the ranges are in `DESCENT`, the day in `src/tank/arrived-today.ts`.

## Errata

- 2027-01-02, Decision and Consequences: `src/tank/world/descent.ts`, `src/tank/world/descent.test.ts` → `src/tank/world/ways/descent.ts`, `src/tank/world/ways/descent.test.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
