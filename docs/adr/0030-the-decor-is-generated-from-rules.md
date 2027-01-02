# ADR 0030: The decor is generated from rules

- Status: Superseded by [ADR 0045](0045-pixel-creatures-from-rules.md), partly: which pixel figures are generators, and how a hue is drawn
- Date: 2026-12-11
- Links: [ADR 0028](0028-the-seabed-is-drawn-at-random.md), [ADR 0029](0029-small-creatures-are-pixel-art.md)

## Context

On the preview of the random seabed the owner still saw pieces repeat: a flower's head came from five fixed pairs, the starfish was always `*`, the shells and pebbles came from a list of seven, each pixel figure from three palettes, the bottle was always the same; over the floor, the stalks, rays and surface were the page's own on every visit, and every bubble grew through the same four characters. He asked that nothing be picked from a set number of models: each piece built on the spot from its characters, so it never repeats. One of those lists also held `∴`, which the mono font's files do not hold: the browser drew it in another font, out of the grid's columns.

## Decision

- **A piece is a generator**: rules and ranges (how many stems, where a branch forks, how wide a rim is), its characters drawn from families (`src/tank/world/glyphs.ts`): round things, stars, letters, specks, stems. No list of finished shapes.
- **Rules keep it readable**: a flower stays a stem under a head, a coral's branches never meet, each piece within its bounds (`pieces.test.ts`).
- **Colours drawn, not picked**: a pixel figure's letters share dyes, each a set of tones (oklch lightness and chroma, a turn off the dye's hue) and the hue ranges it is drawn in; the whole a little lighter or darker, more or less vivid (`colour` in `src/tank/pixel-art/dyes.ts`). Colours that never change, an eye or a sheet of paper, stay fixed.
- **Figures drawn too**: the bottle (its neck and body lengths, a cork, a message or something in it) and the pebbles (one to three, each its own oval) are generators, like the pieces in characters.
- **Over the floor too**: each visit draws the far and front stalks (how many, height, turns, place), the rays (how many, place, slant, width, brightness), one length of the surface's wave, the snow's specks and the moment the light's waves start from (`DRAWN` in `decor.ts`); the page's HTML stays the look without JavaScript. Each bubble draws its own characters as it grows, its star and its halo (`bubbleLooks` in `world/sim/bubbles.ts`).
- **Only characters the mono font holds**: every family lies in IBM Plex Mono's Latin and box-drawing files, checked against the font package's own ranges (`glyphs.test.ts`).

## Consequences

- A new piece or a new look is a rule or a family's character, not a new shape to draw by hand ([Recipes](../recipes.md#add-a-piece-to-the-seabed)).
- `pieces.test.ts` holds each generator to many shapes from many seeds: a generator that falls back to a few shapes fails it.
- A character outside the font's files fails `glyphs.test.ts`, on the families and on whole floors.
- The visual tests fix `Math.random`, so every drawn look stays the same there; `npm run gallery` shows real floors from many seeds, to judge the variety by eye.

## Errata

- 2026-12-15, Decision, Over the floor too: `bubbleLooks` in `sim.ts` → in `sim/bubbles.ts`, sim.ts split into `src/tank/sim/` ([#117](https://github.com/Nexlein/Asciarium/pull/117))
- 2026-12-15, Decision: `src/tank/glyphs.ts`, `sim/bubbles.ts` → `src/tank/world/glyphs.ts`, `world/sim/bubbles.ts`, src/tank/ sorted into folders by job ([#118](https://github.com/Nexlein/Asciarium/pull/118))
- 2027-01-02, Decision, Over the floor too: the stalks and the rays, all of them on every visit → as many as drawn, each ray as bright as drawn too
- 2027-01-02, Decision, Colours drawn, not picked: `colour` in `pixels.ts` → in `src/tank/pixel-art/dyes.ts`, shared with the sky's and the motifs' pixels
