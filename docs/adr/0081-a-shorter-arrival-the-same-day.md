# ADR 0081: A shorter arrival the same day

- Status: Accepted
- Date: 2026-12-30
- Links: [ADR 0036](0036-the-page-arrives-from-above-the-water.md), [ADR 0044](0044-asciarium-s-own-legal-page.md), [ADR 0040](0040-a-hint-for-a-first-visit.md)

## Context

The page played its whole arrival each time it loaded: three to four seconds before the words can be read, on a reload and a change of language too. ADR 0036 said to look again if it tired those who come back. The owner took this plan on 2026-12-30, and asked that no two arrivals be alike.

## Decision

In full the first time each day, short after that. Weighed and left: in full once ever (the sky changes with the hour, the moon and the weather, and is worth another look), and nothing at all once seen (the tank would open with a jump).

| Point                | Choice                                                                                                                                                                                                                        |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The two lengths      | the same arrival with other ranges (`full` and `short` of `DESCENT`, in `src/tank/world/descent.ts`)                                                                                                                          |
| Seen                 | it arrived with the page in sight, played out or cut short by the visitor; not a tab behind, nor a page left on its way down, nor a tank held still                                                                           |
| Kept                 | the visitor's day, in this browser only (`localStorage`, key `tank-arrived`), named on the legal page. Storage blocked: in full each time                                                                                     |
| Who shortens it      | the script, as it takes the camera over: within half a second of the first paint on a later visit, on a slow phone too. The head script stays as it was. A script so late that the camera is on its way lets it go on in full |
| Drawn anew each time | how high the camera starts, how long it holds and sinks; the flash; how many bubbles, how large as a whole and how fast; when, how fast and from where the words, their buttons and the bar come in, in any order             |
| The first fish       | a favourite way in for each visit, so on one most fall from the sky and on another most rise from the floor; one pace for them all. Never past a wall alone: slow to be seen, it would leave the water empty for seconds      |

| Measured in Chromium, seconds from the first paint               | In full, before | In full    | Short      |
| ---------------------------------------------------------------- | --------------- | ---------- | ---------- |
| The words, their buttons and the bar are in (by the ranges)      | 3.2 to 3.9      | 2.9 to 4.2 | 1.1 to 1.9 |
| Three fish show, on a wide screen (the middle visit of 20 or so) | 2.7             | 2.6        | 1.5        |
| Three fish show, on a phone (the middle visit of 20 or so)       | 3.5             | 3.3        | 1.8        |

## Consequences

- Every time in `src/styles/descent.css` is a share of the camera's, so a third length is a row of `DESCENT` and nothing else.
- A fish swapped in during the visit comes as before, each way as likely as `ENTRY.ways` has it: the favourite is the first cast's.
- Tests: `src/tank/arrived-today.test.ts` (the day, storage blocked), `src/tank/world/descent.test.ts` (both lengths' ranges, the favourite, a late script), `e2e/tank-descent.spec.ts` (in full, then short in either language, in full the next day; a page left or behind not counted).
- Revisit if even the short one tires, or if a visitor misses the sky: the ranges are in `DESCENT`, the day in `src/tank/arrived-today.ts`.
