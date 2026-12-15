# ADR 0035: A fish made goes into the water one of three ways, drawn at random

- Status: Accepted
- Date: 2026-12-13
- Links: [PR #93](https://github.com/Nexlein/Asciarium/pull/93), [ADR 0010](0010-accessibility-and-motion.md), [ADR 0022](0022-make-a-fish-in-the-page.md), [ADR 0031](0031-a-fish-swims-in-its-own-way.md), [ADR 0034](0034-make-a-fish-on-the-fish.md)

## Context

A fish made joined the tank at once ([ADR 0022](0022-make-a-fish-in-the-page.md)). The first version of PR #93 let it go from the maker's preview: the preview gathered itself in the pane, the pane closed, and the fish swam from there to its place in two strokes. The owner found it mechanical and asked for something more natural (2026-12-13). They proposed two ideas, the preview fading where it stands then the fish coming in from a side, and the preview swimming off slowly as it shrinks, and accepted a third, a dive from the surface. Then they chose all three, each visitor drawing one, with as much drawn at random as the look allows, as for the rest of the tank.

## Decision

| Point     | Choice                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The draw  | each let-go draws its way, a third of the chance each, and its parameters, each within a range (`planLaunch` and `LAUNCH` in `src/tank/world/launch.ts`): nothing stored, so a reload may draw another                                                                                                                                                                                                                      |
| In        | the pane fades whole, the still preview with it. The fish swims in past a side wall drawn at random, at a height drawn in the water below the words, at its cruise, after a delay drawn, its name with it; out of sight till it reaches the wall, no tap, turn or wander before (`launchX` in `src/tank/world/sim/entering.ts`)                                                                                             |
| Swim      | the preview swims slowly off the way it faces, speeding up, shrinking to the fish's size and drifting down to a height drawn, tilting as the fish tilts; the glass clears round it once it is on its way (a delay drawn), and the parts' words go at once. The fish takes over as the swim ends, where the preview is by then, at the speed it ended on, as the preview coasts on and fades over it; its name then fades in |
| Dive      | the pane fades whole. The fish shows just under the surface at a place drawn across the tank, facing a way drawn, a ring on the water and bubbles where it went in; it falls nose down, fast then slowing, and levels out at a height drawn, in a time drawn (`diveAt` in `src/tank/world/launch.ts`)                                                                                                                       |
| The water | each way ends below the words and their calm pool, the fish's bob kept out of it and in the tank (`launch` in `src/tank/arrivals.ts`)                                                                                                                                                                                                                                                                                       |
| Who moves | the preview, itself, swims off: the pane sits above the tank's planes, each its own stacking context, so no fish in the tank could swim over it. The pane is held where it was while the words over it change (a `ResizeObserver`), and closes once the preview is gone                                                                                                                                                     |
| Held      | the pause or reduced motion, before or during: the fish shows at once where it swims, whole, as one found does. Escape or another pane during the swim: the fish lands at once where the swim ends, as the pane goes                                                                                                                                                                                                        |

## Consequences

- The world takes a fish let in three ways (`Launch` and `addFish` in `src/tank/world/sim/entering.ts`): where the preview's swim ended, past a wall, or from the surface. `settleWorld` ends a dive and brings a fish past a wall into the tank, for the pause.
- The name under a fish past a wall stays out of sight with it: it moves along no further than it overhangs the fish (`nameShift` in `src/tank/draw/render.ts`), and the fish starts out further by how much wider its name is (`nameOverhang`).
- The hand-off is sized from the preview's characters measured at rest and the fish's width as the tank draws it (`lineWidth`). Characters this small may be drawn a pixel wider on some screens: a few percent, under the coast's fade.
- A resize while a fish comes in keeps it as far out; a tap leaves a fish past a wall alone.
- Tests: `src/tank/world/launch.test.ts` (the draw, every range and its ends, the swim's path and frames, the dive), `src/tank/world/sim/entering.test.ts` (each way in the world, held, the pause, a resize), `src/tank/world/school.test.ts`, `src/tank/draw/render.test.ts`, `e2e/tank-maker.spec.ts` (each way, its hand-off, the pause during each, Escape).
- Revisit if a way looks wrong on a screen size or a browser, or to add a fourth way: a row in `LAUNCH`, a branch in `planLaunch` and `launch`.

## Errata

- 2026-12-15, Decision, The water: `launch` in `src/tank/tank.ts` → in `src/tank/arrivals.ts`, the boot split out of tank.ts ([#116](https://github.com/Nexlein/Asciarium/pull/116))
- 2026-12-15, Decision, In, and Consequences, the world and its tests: `src/tank/sim.ts`, `src/tank/sim.test.ts` → `src/tank/sim/entering.ts`, `src/tank/sim/entering.test.ts`, sim.ts split into `src/tank/sim/` ([#117](https://github.com/Nexlein/Asciarium/pull/117))
