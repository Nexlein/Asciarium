# ADR 0060: Figures drawn from enough parts to seldom repeat

- Status: Accepted
- Date: 2026-12-19
- Links: supersedes [ADR 0045](0045-pixel-creatures-from-rules.md), partly; [ADR 0048](0048-the-seabed-s-budget-and-its-pieces-ranges.md), [ADR 0030](0030-the-decor-is-generated-from-rules.md); [#139](https://github.com/Nexlein/Asciarium/pull/139)

## Context

[ADR 0045](0045-pixel-creatures-from-rules.md) made every pixel figure a generator, and the header of `src/tank/seabed/figures/figure.ts`, then over the figures themselves, said no two floors draw the same crab or the same shell; it now says a floor seldom does. The wave-6 audit of 2026-12-18 drew each figure from 2000 seeds and counted the distinct drawings. Four figures drew only their sizes, each range two whole values, so they had very few:

| Figure | Distinct of 2000 | The most common |
| ------ | ---------------- | --------------- |
| cockle | 22               | 11.8%           |
| crab   | 32               | 3.8%            |
| chest  | 36               | 3.5%            |
| clam   | 48               | 2.6%            |

The bottle was always 8 columns wide. The other figures drew from 216 (the anchor) to 2000 (the urchin, the shrimp).

## Decision

- **A figure draws its parts, not only its sizes**: what was fixed in each of the four is drawn from a named range in `SHAPES`, or picked one way or the other.

| Figure | Drawn now, beside its sizes                                                                                                           |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| crab   | how high it lifts its claws when it stops and how far it opens its pincers (together within `CLAWS_UP`), its shine, spots on its back |
| chest  | its lock's width and rows, a second band a side where it clears the lock, which row its planks' seams start on                        |
| clam   | how round its top shell is, how many of its rows are lit, its lip's frill                                                             |
| cockle | how round its dome is, where its ribs fan from, which ribs are light, now and then a pale growth band (`COCKLE_BANDED`)               |
| bottle | its width, 7 to 9 columns, 8 or 9 when it holds a message, so its shine shows beside it                                               |

- **The old drawing stays one of those drawn**: a range replacing a number is centred on it where it can be, as in [ADR 0048](0048-the-seabed-s-budget-and-its-pieces-ranges.md) (the crab's lift, reach and shine, the shells' roundness and lit share, the cockle's hinge, the bottle's width), else starts at it (the chest's lock, hasp and bands: one less would leave no lock or no hasp). The crab's spots and the cockle's band are new, and a crab without spots and a cockle without a band are still drawn. The clam's frill is new too, and replaces its lip lit all along.
- This supersedes, in [ADR 0045](0045-pixel-creatures-from-rules.md), that a figure draws only its sizes, and the bottle's hand-drawn width.
- **Measured over 2000 seeds** (each figure drawn from seed × 7919):

| Figure | Distinct, before | Distinct, after | The most common, after |
| ------ | ---------------- | --------------- | ---------------------- |
| cockle | 22               | 770             | 1.7%                   |
| crab   | 32               | 1711            | 0.3%                   |
| chest  | 36               | 617             | 0.8%                   |
| clam   | 48               | 1174            | 0.4%                   |
| bottle | 481              | 868             | 0.7%                   |

- **Checked** (`figures.test.ts`), from 400 seeds: every figure but the pebbles has more than 100 drawings and none comes more than 3% of the time; bottles come 7, 8 and 9 wide, each holding a message with its shine beside it; a shrimp takes as many draws whichever way it is drawn.

## Consequences

- The four figures and the bottle take more draws, so every seeded floor's draws after the first of them moved, and the visual shots with them.
- The anchor (216 of 2000), the pebbles (511, the most common 8.2%: one small pebble) and the seahorse (535) are left as they are: the audit did not find them short. Widening a small figure further may need a larger bound in `figures.test.ts`, so a larger room on the floor.
- Two parts stay one of a kind. The shrimp's `fore` (`SHRIMP_BODY`) sets where a little curled shrimp's belly row ends, which its two legs (`bentLegs`) were found for: a range needs that re-proved at both its ends. The bottle's message is one small drawing, as a glyph is, the bottle round it drawn and its cork as wide as its neck.
- A new figure, or a new part of one, is a range in `SHAPES` or a pick, and the spread is measured the same way before it ships.

## Errata

- 2027-01-02, Context: the header of `src/tank/seabed/figures.ts` → the header of `src/tank/seabed/figures/figure.ts`, the figures in files of their own ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
