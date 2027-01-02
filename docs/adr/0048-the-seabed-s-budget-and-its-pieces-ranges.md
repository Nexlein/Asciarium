# ADR 0048: The seabed's budget and its pieces' ranges

- Status: Accepted
- Date: 2026-12-15
- Links: supersedes [ADR 0028](0028-the-seabed-is-drawn-at-random.md), partly, [ADR 0047](0047-motion-from-named-ranges.md), [ADR 0045](0045-pixel-creatures-from-rules.md), [ADR 0030](0030-the-decor-is-generated-from-rules.md)

## Context

[ADR 0028](0028-the-seabed-is-drawn-at-random.md) put every count, size and chance of the floor in one budget, and left a draw that only picks a side, a shape or a look where it is drawn. The final audit of 2026-12-14 found counts and chances outside the budget (how many scenes either side of the width's, the small things' kinds, the sediment's grains and shells, a far stalk of kelp, the worms), the small things a fixed number per width, and about fifty shape ranges written inline in the pieces, the sand and the motifs. It asked the owner whether those shape ranges should move too. The owner's default, taken in the audit's plan: counts and chances in the budget, a piece's shape ranges beside it.

## Decision

- **The budget** (`src/tank/seabed/budget.ts`): every count, size and chance the composer draws within, per screen: how many scenes and how far their count strays, the rocks' and the beds' sizes, the worms, a meadow's beds, the small things per 100 columns as a range and their kinds as weighted shares in one draw (`drawWeighted`), the grains of the sand and of the sediment, the shells buried in it, a shell or pebbles, a far stalk of kelp.
- **A piece's ranges beside it**: named at the top of its file, never inline: `SHAPES` and `LOOKS` in `pieces.ts`, `SAND` in `ground.ts`, `SHAPES` and `LOOKS` in `motifs.ts`, `STAR` in `figures/garden.ts`, a bottle's `BOTTLE` and `SINKS` in `figures/wreck.ts`, a worm's tube, a kelp's foot and a seahorse's hold in `reef.ts`, the gaps' share of the open sand in `compose.ts`. Only an even pick of a side or a way stays inline (`random() < 0.5`). This supersedes, in [ADR 0028](0028-the-seabed-is-drawn-at-random.md), a draw that only picks a side, a shape or a look staying where it is drawn.
- **The middle stays**: each new range's middle is the number it replaces, as in [ADR 0047](0047-motion-from-named-ranges.md). A phone's garden keeps two corals: a range round two would leave one coral alone or crowd a phone's floor with three.

## Consequences

- A new count or chance of the floor is a budget entry for both screens; a new shape range, a name at the top of its piece's file ([Recipes](../recipes.md#add-a-piece-to-the-seabed)).
- The small things' count, now a range, takes one draw more; the sediment's shells, whose count was drawn again at each turn of their loop, take it once. The seeded floors moved, and the visual shots with them; with every draw at its middle, the floor is the one it was.

## Errata

- 2027-01-02, Decision: a bottle's `BOTTLE` and `SINKS` in `figures.ts`, a worm's tube, a kelp's foot and a seahorse's hold in `scenes.ts` → a bottle's `BOTTLE` and `SINKS` in `figures/wreck.ts`, a worm's tube, a kelp's foot and a seahorse's hold in `reef.ts`
- 2027-01-02, Decision, A piece's ranges beside it: `STAR` in `twins.ts` → in `figures/garden.ts`, the pixel garden's figures in a file of their own
