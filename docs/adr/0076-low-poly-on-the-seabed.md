# ADR 0076: Low poly on the seabed

- Status: Superseded by [ADR 0085](0085-the-whole-seabed-in-three-styles.md), partly: which things come in pixels, and how many may be drawn
- Date: 2026-12-24
- Links: supersedes [ADR 0032](0032-ascii-and-pixel-art-mixed.md), partly, and [ADR 0029](0029-small-creatures-are-pixel-art.md), partly; [ADR 0075](0075-low-poly.md), [ADR 0030](0030-the-decor-is-generated-from-rules.md), [ADR 0036](0036-the-page-arrives-from-above-the-water.md), [ADR 0037](0037-download-a-fish-as-a-picture.md), [ADR 0010](0010-accessibility-and-motion.md)

## Context

The owner's fish is drawn in low poly ([ADR 0075](0075-low-poly.md)). He then asked for the style wherever the tank already draws a thing in more than one way, drawn at random as the others are, so that it belongs to the whole tank and not to one fish.

## Decision

- **Three styles in the visit's mix** (`src/tank/world/mix.ts`): each visit draws how readily a thing comes in characters, in pixels and in low poly, each between a half and one and a half, one beside the others. About a third each over many visits; one visit leans one way, the next another. How often a thing comes mixed, in characters with some parts in pixels, stays as [ADR 0032](0032-ascii-and-pixel-art-mixed.md) has it. No thing is half low poly: its faces are lit as one.
- **What comes in which style**:

    | Thing                                                                                                                                    | Characters | Pixels | Mixed | Low poly |
    | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ | ----- | -------- |
    | crab, hermit crab, shrimp, snail, seahorse, clam, scallop, urchin, bottle, anchor, chest                                                 | no         | yes    | no    | yes      |
    | starfish, sponge tubes, shells and pebbles on the sand and in the sediment, eyes in a cave                                               | yes        | yes    | no    | yes      |
    | anemones, worms                                                                                                                          | yes        | yes    | yes   | yes      |
    | sea flowers, branching corals                                                                                                            | yes        | no     | yes   | yes      |
    | sea fans, rocks, kelp (behind a rock, far off, close to the glass), grass                                                                | yes        | no     | no    | yes      |
    | bubbles in the tank (gold and marked ones too, their pop), in the rush of the page's arrival and on a downloaded picture; crumbs of food | yes        | yes    | no    | yes      |
    | snow                                                                                                                                     | yes        | yes    | no    | no       |

- **A model for each kind** (`src/tank/seabed/low-poly/`), drawn from ranges as a pixel figure is: its size, its parts, its pose. `things.ts` lists each creature and thing once with both its makers; `looks.ts` dresses either, turns it and sinks it in the sand, so what lays it, draws it and moves it knows no style. What also comes in characters draws its style where it is laid (`scenes.ts`).
- **Its colours** (`tints.ts`): a hue of its own, any, or its piece's; tips in a hue near it or across from it; wood, gold, rock and leaves near what they are in nature, each a little its own; shell, iron, glass, pebbles and what a bottle holds in hues drawn from ranges far apart. Each thing is a little lighter or darker as a whole, more or less vivid; what lives, by more than what lies there. Some flowers of a bed open in a hue beside the others'. The light gives the rest.
- **It leans** a little, what lies still on the sand: a bottle, an anchor, a chest, a shell. What of its foot the sand covers is cut flat.
- **A motif** (`src/tank/low-poly/motifs.ts`, the seabed's beside its models) stands in a character's place and takes the colour around it, each face so much of that colour on its way to the water's blue or to the light. A gold bubble, a visitor's own bubbles and a shell in the sediment need no colour of their own.
- **A bubble keeps its own cut** as it grows, and breaks in shards.
- **The landscape is as large as its characters are** (`low-poly/landscape.ts`). A rock is cut from the rock in characters: corners picked along its outline, straight from one to the next, and its height at each column then follows what is drawn, so the crab that climbs it, a crumb, a worm or a coral on top stands on the facets. On the grid it takes its room, blank. The rocks of one reef share their style and their stone. A stalk of kelp and a tuft of grass each draw their own style.
- **The budget** (`drawn` in `budget.ts`) counts low poly with pixels and mixed things, among those that may come in characters. It rose from 12 to 16 on a wide screen and from 6 to 8 on a phone as the rocks, the kelp and the grass joined those; a reef's rocks count as one.

Not chosen:

- Snow in low poly: a speck is a pixel or two, with no room for a face.
- The icons, the cursors and the three small bubbles of the first visit's hint: signs, kept in the one style each has. The page without JavaScript and the 404 page: fixed drawings, in characters.
- The sand, the dunes and the rays: the sand is the ground every style stands on, the rays are light.
- The visitors' fish: they are the characters each visitor typed, and stay so.
- A light for each thing, or one for each theme: [ADR 0075](0075-low-poly.md) has one for the whole tank.

## Consequences

- The three styles stand side by side on one floor: they share the grid, the sand line and the hues, not the way they are drawn.
- A fourth style would be one more weight in the mix, one more maker for each kind in `things.ts`, and one more way for each thing that also comes in characters (`scenes.ts`, `compose.ts`, `twins.ts`, `bubbles-and-crumbs.ts`, `decor.ts`).
- Each kind has two shapes to keep: `figures.test.ts` and `low-poly/models.test.ts` hold each to its bounds and to its poses.
