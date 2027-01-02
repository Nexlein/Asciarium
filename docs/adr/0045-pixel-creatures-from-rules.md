# ADR 0045: Pixel creatures from rules

- Status: Superseded by [ADR 0049](0049-a-cuter-shrimp-that-walks-on-its-legs.md), partly: the shrimp's look and size; by [ADR 0060](0060-figures-drawn-from-enough-parts-to-seldom-repeat.md), partly: a figure's parts drawn beside its sizes, and the bottle's width
- Date: 2026-12-15
- Links: [ADR 0029](0029-small-creatures-are-pixel-art.md), [ADR 0030](0030-the-decor-is-generated-from-rules.md), [ADR 0028](0028-the-seabed-is-drawn-at-random.md)

## Context

[ADR 0030](0030-the-decor-is-generated-from-rules.md) asked that no piece come from a set of finished shapes, but it turned only the bottle, the chest and the pebbles into generators. The final audit of 2026-12-14 found the eleven other pixel figures still one hand-drawn shape each: the clam, scallop, seahorse, shrimp, anchor, urchin, crab, hermit crab, snail, cockle and spiral shell. A visitor saw the same crab and the same shells on every visit; only the hue, the facing and the sinking changed. The audit also found that a figure's hue picked one of its ranges first, then a hue in it: a 50° range came up as often as an 89° one.

## Decision

- **Every pixel figure is a generator** (`src/tank/seabed/figures/`): a function of the floor's random, its rules fixed (a crab is a body, two claws, eyes on stalks, legs either side), its sizes drawn within the named ranges of `SHAPES` (a crab's body, claws, legs and stalks; an urchin's spines and their length; a shell's ribs or coil). No list of shapes, no fixed drawing.
- **A figure keeps what [ADR 0029](0029-small-creatures-are-pixel-art.md) gave it**: its letters and tones, its hue ranges, the way it faces, how deep it may sink (now a share of its height), and about its hand-drawn size, so it fits the room the floor gives it.
- **Poses from one drawing**: a creature that moves draws all its poses from the same sizes, in one box (the crab's walk and stop, the clam shut and open, the hermit crab out and in, the shrimp's steps), so it stays itself as it moves.
- **Each degree of a hue as likely**: a dye draws its range weighted by its width, then a hue in it (`colour` in `src/tank/pixel-art/dyes.ts`).
- **Checked over many seeds** (`figures.test.ts`): sizes within bounds, the outline closed round what it fills, the silhouette's own marks (a crab and a shell the same mirrored, an urchin's spines over its foot, a seahorse's snout out past its eye), many shapes from forty seeds, one shape from one seed.

This supersedes the fixed drawings of [ADR 0029](0029-small-creatures-are-pixel-art.md), and in [ADR 0030](0030-the-decor-is-generated-from-rules.md) which figures are generators and how a hue is drawn.

## Consequences

- A new pixel figure is a generator with its ranges in `SHAPES`, never a drawing ([Recipes](../recipes.md#add-a-piece-to-the-seabed)).
- The floor draws each figure's shape with its random, so one seed still draws one floor, but every floor's draws after the first figure moved: the visual tests' shots changed with this decision.
- A figure drawn from rules can read less well than a hand-drawn one at some sizes: `npm run gallery` and a look at the floors judge that, and the ranges are where to tighten it.

## Errata

- 2027-01-02, Decision: `src/tank/seabed/figures.ts` → `src/tank/seabed/figures/`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
