# ADR 0030: The decor is generated from rules

- Status: Accepted
- Date: 2026-12-11
- Links: [ADR 0028](0028-the-seabed-is-drawn-at-random.md), [ADR 0029](0029-small-creatures-are-pixel-art.md)

## Context

On the preview of the random seabed the owner still saw pieces repeat: a flower's head came from five fixed pairs, the starfish was always `*`, the shells and pebbles came from a list of seven. He asked that nothing be picked from a set number of models: each piece built on the spot from its characters, so it never repeats. One of those lists also held `∴`, which the mono font's files do not hold: the browser drew it in another font, out of the grid's columns.

## Decision

- **A piece is a generator**: rules and ranges (how many stems, where a branch forks, how wide a rim is), its characters drawn from families (`src/tank/seabed/glyphs.ts`): round things, stars, letters, specks, stems. No list of finished shapes.
- **Rules keep it readable**: a flower stays a stem under a head, a coral's branches never meet, each piece within its bounds (`pieces.test.ts`).
- **Only characters the mono font holds**: every family lies in IBM Plex Mono's Latin and box-drawing files, checked against the font package's own ranges (`glyphs.test.ts`).

## Consequences

- A new piece or a new look is a rule or a family's character, not a new shape to draw by hand ([Recipes](../recipes.md#add-a-piece-to-the-seabed)).
- `pieces.test.ts` holds each generator to many shapes from many seeds: a generator that falls back to a few shapes fails it.
- A character outside the font's files fails `glyphs.test.ts`, on the families and on whole floors.
