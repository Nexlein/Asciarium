# ADR 0083: A night sky never twice the same

- Status: Accepted
- Date: 2026-12-30
- Links: [ADR 0036](0036-the-page-arrives-from-above-the-water.md), [ADR 0009](0009-no-open-source-license.md), [ADR 0030](0030-the-decor-is-generated-from-rules.md), [ADR 0032](0032-ascii-and-pixel-art-mixed.md), [ADR 0076](0076-low-poly-on-the-seabed.md), [ADR 0084](0084-the-whole-sky-in-three-styles.md)

## Context

The night's stars were four characters, all one size, spread evenly. The owner asked on 2026-12-30 for stars and constellations in the three styles, and for everything about them to change: where they are, how large, how bright, how near one another, five stars or twenty; and for every real constellation to have its chance, anywhere, of any size, any way up.

## Decision

| Point                 | Choice                                                                                                                                                                                                                             |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A star                | its own style by the visit's mix, size, light, tint (blue or gold) and twinkle, if it twinkles: how deep, how fast (`STAR` in `src/tank/world/sky/stars.ts`)                                                                       |
| The loose stars       | how many, how many of them in groups or trails, how long and wide those are, how many faint ones for a bright one: all drawn each night (`SKY.stars` in `src/tank/world/sky/sky.ts`, `NIGHT`)                                      |
| An invented figure    | 4 to 20 stars, near one another or far, on a straight way or a winding one, with branches and loops; no line crosses another (`INVENTED` in `src/tank/world/sky/constellations.ts`)                                                |
| A real one            | about one in three (`REAL_CHANCE`), each of the 88 as likely, never the same twice a night. Its true shape and its stars' true brightness; its place, its size and its way up drawn. Never in a mirror: it would be another figure |
| Its lines             | in characters, pixels or low poly by the mix, their dots or dashes near or far apart                                                                                                                                               |
| Where the 88 are from | [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn, BSD 3-Clause: `src/tank/world/sky/star-atlas.ts`, its notice served in `public/constellations-LICENSE.txt`                                                   |
| Their script          | `src/tank/draw/arrival/constellations-view.ts` with the rules and the atlas, about 8 kB, asked for only on a night with constellations. Not to be had as the camera starts down, the loose stars shine alone                       |

Weighed and left:

| Left                                                                  | Why                                                                                                          |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Only the constellations the visitor can see, the way up they see them | any of the 88 anywhere is what the owner asked for; it is a sky of its own, not a map                        |
| The lines of the International Astronomical Union                     | it sets the borders, the names and the abbreviations: the lines are a custom, and differ from chart to chart |
| Their names on the sky                                                | the arrival lasts seconds: nobody would have the time to read them                                           |
| The stars on a canvas                                                 | they would need their own drawing of each style, where elements share the tank's                             |

## Consequences

- The constellations are drawn from a seed of their own (`SkyPlan.constellations`): the same ones whenever their script comes.
- The longest real ones go a quarter of the way round the sky: the projection is stereographic, which keeps shapes.
- Mira, in the Whale, comes and goes: it has the light of its best days, on average. Five double stars have the light the eye sees, their two halves together: the header of `star-atlas.ts` names them.
- Who serves the page can tell from the request for their script that it is a night with constellations where the visitor is; nothing else is sent, nothing kept.
- Two stars of a constellation never hide each other, both made smaller alike: the brighter stays the larger, and where there is room the line between them shows.
- Tests: `src/tank/world/sky/star-atlas.test.ts`, `src/tank/world/sky/stars.test.ts`, `src/tank/world/sky/constellations.test.ts`, `src/tank/world/sky/sky.test.ts`, `e2e/tank-descent.spec.ts`.
- Revisit to change how a night looks: [the recipes](../recipes.md#change-the-night-sky).

## Errata

- 2027-01-02, Decision and Consequences: `src/tank/world/stars.ts`, `src/tank/world/sky.ts`, `src/tank/world/constellations.ts`, `src/tank/world/star-atlas.ts`, `src/tank/draw/constellations-view.ts`, `src/tank/world/star-atlas.test.ts`, `src/tank/world/stars.test.ts`, `src/tank/world/constellations.test.ts`, `src/tank/world/sky.test.ts` → `src/tank/world/sky/stars.ts`, `src/tank/world/sky/sky.ts`, `src/tank/world/sky/constellations.ts`, `src/tank/world/sky/star-atlas.ts`, `src/tank/draw/arrival/constellations-view.ts`, `src/tank/world/sky/star-atlas.test.ts`, `src/tank/world/sky/stars.test.ts`, `src/tank/world/sky/constellations.test.ts`, `src/tank/world/sky/sky.test.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
