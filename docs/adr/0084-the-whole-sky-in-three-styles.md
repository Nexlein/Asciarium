# ADR 0084: The whole sky in three styles

- Status: Accepted
- Date: 2026-12-30
- Links: [ADR 0036](0036-the-page-arrives-from-above-the-water.md), [ADR 0076](0076-low-poly-on-the-seabed.md), [ADR 0082](0082-weather-at-the-surface.md), [ADR 0083](0083-a-night-sky-never-twice-the-same.md)

## Context

The stars, the constellations and the weather at the surface came in characters, in pixels and in low poly; the rest of the arrival's sky, its sea and the tank's own surface came in characters alone, each piece the size of the others. The owner asked on 2026-12-30 that nothing be forgotten: the styles and the chance wherever they belong.

## Decision

Each piece draws its own style by the visit's mix, its size and how clear it is (`LOOKS` in `src/tank/world/sky/sky.ts`); of the moon, its lit part alone, so its dark side still hides the stars.

| Piece                         | In characters             | In pixels                       | In low poly                     | Drawn too                                       |
| ----------------------------- | ------------------------- | ------------------------------- | ------------------------------- | ----------------------------------------------- |
| Sun                           | rows of dense characters  | a disc, its heart lighter       | flats round a middle, its rays  | its disc, how many rays, how long; how high     |
| Moon                          | the same, as lit          | its craters a tone darker       | flats, as lit                   | its craters; how high; its phase is the date's  |
| Cloud                         | three lines               | lit on top, shaded at its foot  | flats lit from above            | how many humps, each its own                    |
| Bird                          | `v` `~v~` `^v^` `-v-`     | two wings, a pixel a step       | two wings                       | how long its wings are, how high they go        |
| Rain and snow as they fall    | a stroke; a flake         | a line of pixels; a small star  | a sliver; a star of six arms    | how long, how fast; a flake sways and turns     |
| Rainbow                       | dense characters, by band | squares                         | flats, each its own light       | how wide, how thick, how much is under the sea  |
| Shooting star                 | a tail and a head         | a tail that thins               | a sliver                        | either way, where from, how long, how fast      |
| Sea of the arrival, its glint | characters                | the same line, stroke by stroke | the same line, stroke by stroke | its waves, how much it sways; one style a visit |
| The tank's surface            | characters                | the same                        | the same                        | one length of its wave, which way it drifts     |

How it is made:

- **One shape, three drawings.** `src/tank/world/sky/sky-shapes.ts` says where a piece is and writes it in characters; `src/tank/pixel-art/sky.ts` and `src/tank/low-poly/sky.ts` draw the same shape. A moon is lit alike in each.
- **Who paints.** `src/tank/draw/arrival/sky-view.ts` the sky, `src/tank/draw/water/sea-view.ts` the sea and any line of water, `src/tank/draw/arrival/descent-view.ts` the camera.
- **A wider sky holds more.** Up to 1.7 times as many clouds, stars and constellations past a usual screen's width (`WIDE`).

Kept in one style:

| Thing                                     | Why                                                                                          |
| ----------------------------------------- | -------------------------------------------------------------------------------------------- |
| The specks that drift down in the tank    | no low poly: a pixel or two, no room for a face (ADR 0076); each has a size of its own since |
| The rays, the light field, the sea's glow | light, not things                                                                            |
| The sky's colours                         | the hour's and the theme's                                                                   |
| The visitors' fish                        | the characters each visitor typed                                                            |

## Consequences

- The page's own script grows by about 4 kB: this is seen on every arrival, so a script of its own would come too late.
- A look is drawn in the plan (`planSky`), a shape as it is painted: the tests of the plan need no page.
- A fourth style would be one more file of drawings, and one more line for each piece in `sky-view.ts`.
- Tests: `src/tank/world/sky/sky-shapes.test.ts`, `src/tank/pixel-art/sky.test.ts`, `src/tank/low-poly/sky.test.ts`, `src/tank/draw/arrival/sky-view.test.ts`, `src/tank/world/sky/sky.test.ts`, `e2e/tank-descent.spec.ts`, `e2e/tank-decor.spec.ts`.
- Revisit to add a piece to the sky: [the recipes](../recipes.md#add-a-piece-to-the-sky).

## Errata

- 2027-01-02, Decision and Consequences: `src/tank/world/sky.ts`, `src/tank/world/sky-shapes.ts`, `src/tank/draw/sky-view.ts`, `src/tank/draw/sea-view.ts`, `src/tank/draw/descent-view.ts`, `src/tank/world/sky-shapes.test.ts`, `src/tank/draw/sky-view.test.ts`, `src/tank/world/sky.test.ts` → `src/tank/world/sky/sky.ts`, `src/tank/world/sky/sky-shapes.ts`, `src/tank/draw/arrival/sky-view.ts`, `src/tank/draw/water/sea-view.ts`, `src/tank/draw/arrival/descent-view.ts`, `src/tank/world/sky/sky-shapes.test.ts`, `src/tank/draw/arrival/sky-view.test.ts`, `src/tank/world/sky/sky.test.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
