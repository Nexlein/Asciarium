# ADR 0047: Motion from named ranges

- Status: Accepted
- Date: 2026-12-15
- Links: [ADR 0034](0034-make-a-fish-on-the-fish.md), [ADR 0027](0027-a-fish-turns-round-in-its-own-way.md), [ADR 0028](0028-the-seabed-is-drawn-at-random.md), [ADR 0030](0030-the-decor-is-generated-from-rules.md), [ADR 0045](0045-pixel-creatures-from-rules.md), [ADR 0010](0010-accessibility-and-motion.md)

## Context

The final audit of 2026-12-14 found the tank's motion fixed or inline: the water's light drew the same lines each visit, every bubble swayed alike, the shooting star always flew down to the right, Surprise me gave eight colours, and fades, vents and turn poses were bare numbers in the code. A range came in three shapes (a pair, `{ least, most }`, `{ min, max }`), each with its own helper, and `Math.round` of a draw made each end of a whole range half as likely as the numbers between.

## Decision

- **One shape of a range**: a pair, `Range = readonly [least, most]` (`src/tank/world/chance.ts`), drawn with `within`, a whole number with `drawCount`, each whole number as likely, the ends too. A range whose ends a size or a share scales is no longer whole: `drawNear` rounds a draw within it, so an end barely reached comes as rarely as it is reached (a tuft's flowers, a phone's sky). A pair had the fewer call sites to change and reads short in a block of ranges; a range with more beside it is an object holding it (`count` in `budget.ts`).
- **Motion drawn, not set**: each motion constant becomes a named block of ranges beside its use, its unit in the name or a comment, drawn once a visit (the light, the decor's tempos) or once a piece (a bubble, a fade, a vent's burst, a star's flight).
- **The middle stays**: each range's middle is the value it replaces, so the average tank looks as approved; a range widens only as the audit proposed, and motion stays calm. A phone's own range may sit lower where the wide one would leave its screen: its shooting star starts nearer its side and flies shorter, so it fades in sight.
- **Surprise me draws any hue**: a fish drawn at random takes, for each part, a colour's band, each as likely, then any hue of it, or the theme's ink a tenth of the time (`drawColour` in `src/tank/colours/colours.ts`); the swatches stay what the maker offers. This supersedes, in [ADR 0034](0034-make-a-fish-on-the-fish.md), a fish drawn at random from the swatches only.
- **Still stays still**: a drawn value never starts motion under reduced motion or the visitor's pause ([ADR 0010](0010-accessibility-and-motion.md)).

## Consequences

- A new motion or count is a named range drawn with `within`, `drawCount` or `drawNear`, never a number inline nor a `Math.round` of a draw elsewhere.
- Tests draw each range over many seeds and keep it within its bounds.
- A fish drawn at random may wear a hue between two swatches: no swatch shows chosen until the visitor picks one; the colour's name still says it.
- The world's seeded draws moved where `drawCount` replaced a rounded draw: the visual tests' shots and the world's pinned hashes changed with this decision.

## Errata

- 2027-01-02, Decision: `src/tank/maker/colours.ts` → `src/tank/colours/colours.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
