# ADR 0029: The seabed's small creatures are pixel art

- Status: Accepted
- Date: 2026-12-11
- Links: [ADR 0028](0028-the-seabed-is-drawn-at-random.md), [ADR 0005](0005-strict-csp-no-third-party.md), [ADR 0010](0010-accessibility-and-motion.md)

## Context

The seabed draws its pieces in characters ([ADR 0028](0028-the-seabed-is-drawn-at-random.md)). On the mockups of 2026-12-10 and 2026-12-11 the owner kept the thin lines for the landscape, but not the clam, the scallop, the seahorse or the crab's walk: a few characters could not make them read. The owner pointed at small pixel creatures, such as the shrimp on [krillion.io](https://krillion.io/), as the look to aim for. A mockup in pixel art for the clam, the scallop, the seahorse and a new shrimp was approved; the owner then asked for the anchor, the urchin, the crab, the hermit crab and the snail in the same style, and approved that mockup on 2026-12-11. The same day the owner asked for the bottle, a longer one with a cork and its message, and the small things on the sand in this style too, some of them half buried. The figures are drawn for this site, not copied.

## Decision

- **The landscape in characters, the small creatures in pixels.** Sand, rocks, corals, flowers, grass, kelp, worms, eyes, starfish and what lies in the sediment stay characters; the clam, the scallop, the seahorse, the shrimp, the anchor, the urchin, the crab, the hermit crab, the snail, the bottle, pebbles, a cockle and a spiral shell are pixel figures (`src/tank/seabed/pixels.ts`).
- **A figure is rows of palette letters**, top first, `.` for clear: its poses, the same size, the first the one it stands in; the palettes it may be drawn in, more than one; the way it faces, `left`, `right` or `front`; and, for a thing that lies still, how many of its bottom rows the sand may cover (`sinks`), always less than half.
- **Chance**: each floor dresses a figure in one of its palettes and, if it faces a way, turns it either way and sinks it by up to its `sinks` (`dress`), from the hues' own sequence, so a palette never moves a thing. A sunk thing is drawn without its covered rows, standing on the sand line as cut. A creature that roams goes the way it faces.
- **In the page**: an SVG per pose, a `path` per colour of 2 px square pixels, `shape-rendering: crispEdges` (`draw.ts`). SVG is built with `createElementNS` and its attributes, which the strict CSP allows ([ADR 0005](0005-strict-csp-no-third-party.md)). Poses swap by their opacity, as the characters' do.
- **On the grid**: a figure takes whole columns and rows of the seabed's grid, counted against the column the page measures, or 7 px if that is wider (`cellsOf`, `GRID.narrowest`), so a font drawn narrower still leaves none running past its columns, and stands on sand levelled under all of them.
- **Colours**: each palette is fixed and the same in both themes, checked on the Midnight and Daylight mockups. Forced colours draw the figures as silhouettes in `GrayText`, as the rest of the decor ([ADR 0010](0010-accessibility-and-motion.md)).

## Consequences

- Two styles share the floor; the line between them is the one above. A new small creature is a pixel figure ([Recipes](../recipes.md#add-a-piece-to-the-seabed)).
- A figure's colours do not follow the theme's tokens: a new theme means a look at the figures on it.
- The rest of the site keeps its characters; whether other elements take this style is the owner's call, later.
- Tests: `src/tank/seabed/pixels.test.ts` (poses of one size standing on their foot row, every letter coloured in every palette, `dress`, `pose`, `cellsOf`), `compose.test.ts` (each figure in more than one palette and either way, on level sand), `e2e/tank-seabed.spec.ts` (solid sand under every figure's foot, none over it).
