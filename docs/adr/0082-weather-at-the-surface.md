# ADR 0082: The weather goes on at the surface

- Status: Accepted
- Date: 2026-12-30
- Links: [ADR 0036](0036-the-page-arrives-from-above-the-water.md), [ADR 0010](0010-accessibility-and-motion.md), [ADR 0032](0032-ascii-and-pixel-art-mixed.md), [ADR 0076](0076-low-poly-on-the-seabed.md), [ADR 0083](0083-a-night-sky-never-twice-the-same.md), [ADR 0084](0084-the-whole-sky-in-three-styles.md)

## Context

The weather was in the sky of the arrival, a second or two, then only in how bright the rays were: a visitor could not tell rain from an overcast day. The owner's notes had rain seen from under the water, snow and constellations. He chose on 2026-12-30: constellations invented, now and then a real one; snow in winter, more at Christmas; flakes and ice under it; rain that differs on each visit.

## Decision

| Point          | Choice                                                                                                                                                                                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Rain           | a ring where each drop lands, by the waves, for the whole visit (`src/tank/world/sky/surface.ts`). As hard as in the sky: one strength drawn for both, from a drizzle to a downpour, harder and lighter by turns                                                                                 |
| Snow           | a new weather, in the visitor's winter alone, about twice as often from 24 December to 1 January in the north (`WEATHER` in `src/tank/world/sky/sky.ts`). Flakes sway in the sky, then melt as they sink; on about half of those visits, ice floats by; the rays are paler, less than under rain |
| Constellations | on a night with stars out: [ADR 0083](0083-a-night-sky-never-twice-the-same.md)                                                                                                                                                                                                                  |
| The south      | the browser's time zone tells which half of the world the visitor is in (`src/tank/world/sky/season.ts`): June to August is its winter, the moon is lit on its other side, the sun and the moon cross the sky the other way. Read in the page, as the hour is: never sent, never kept            |
| The three ways | each ring, flake and floe is in characters, in pixels or in low poly, by the visit's mix; what falls in the sky too ([ADR 0084](0084-the-whole-sky-in-three-styles.md))                                                                                                                          |
| Less motion    | the ice stays, still; nothing lands. The pause holds it all where it is                                                                                                                                                                                                                          |
| Its script     | `src/tank/draw/water/surface-view.ts` and its drawings, about 3 kB, asked for only under rain or snow; the sky's part, about 3 kB more, in the page's own. Not to be had, only the light tells the weather, as before                                                                            |

Weighed and left:

| Left                                  | Why                                                                                     |
| ------------------------------------- | --------------------------------------------------------------------------------------- |
| The weather of the visitor's own town | needs where they are, and a third party ([ADR 0005](0005-strict-csp-no-third-party.md)) |
| Rings and flakes on a canvas          | sharper and simpler as elements, a few dozen at most (`MOST`)                           |
| Lightning                             | flashes are a seizure risk (ADR 0036)                                                   |

## Consequences

- What is at the surface is drawn from the visit's seed, apart from everything else: the same seed, the same ice, whenever the script comes.
- What lands is counted along at least so much water, and at most so much (`COUNTED`): by its width alone, a phone's downpour was a drop now and then, and every hard rain looked the same on the widest screens.
- One floe is in sight as the page opens, so a page held still shows ice too; none ever meets another, the window made narrow too.
- The tropics have no winter to go by: there it snows on the north's dates, or the south's from about ten degrees south.
- Every season's list keeps "a few clouds" in the middle of its weights, the sky of the visual tests, which fix every draw at 0.5.
- A test that wants rain or snow sets the date too: the same draw gives another weather in winter.
- Christmas falls in the south's summer: no snow for it there.
- The sky is now written in the site's font: its `pre` elements had the browser's own.
- Tests: `src/tank/world/sky/season.test.ts`, `src/tank/world/sky/surface.test.ts`, `src/tank/world/sky/sky.test.ts`, `src/tank/draw/arrival/sky-view.test.ts`, `src/tank/draw/water/surface-view.test.ts`, `src/tank/pixel-art/weather.test.ts`, `src/tank/low-poly/weather.test.ts`, `e2e/tank-weather.spec.ts`, `e2e/tank-descent.spec.ts`.
- Revisit to add a weather: [the recipes](../recipes.md#add-a-weather).

## Errata

- 2027-01-02, Decision and Consequences: `src/tank/world/surface.ts`, `src/tank/world/sky.ts`, `src/tank/world/season.ts`, `src/tank/draw/surface-view.ts`, `src/tank/world/season.test.ts`, `src/tank/world/surface.test.ts`, `src/tank/world/sky.test.ts`, `src/tank/draw/sky-view.test.ts`, `src/tank/draw/surface-view.test.ts` → `src/tank/world/sky/surface.ts`, `src/tank/world/sky/sky.ts`, `src/tank/world/sky/season.ts`, `src/tank/draw/water/surface-view.ts`, `src/tank/world/sky/season.test.ts`, `src/tank/world/sky/surface.test.ts`, `src/tank/world/sky/sky.test.ts`, `src/tank/draw/arrival/sky-view.test.ts`, `src/tank/draw/water/surface-view.test.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
