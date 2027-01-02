# ADR 0086: The water is alive

- Status: Accepted
- Date: 2026-12-31
- Links: supersedes [ADR 0028](0028-the-seabed-is-drawn-at-random.md), [ADR 0031](0031-a-fish-swims-in-its-own-way.md), [ADR 0038](0038-feeding-the-fish.md) and [ADR 0077](0077-passers-by.md), partly; [ADR 0080](0080-the-fish-have-a-mind-of-their-own.md), [ADR 0085](0085-the-whole-seabed-in-three-styles.md)

## Context

The fish, the seabed and the sky change on every visit; the water between them did not. Nothing passed through it, it did not answer a pointer at night but for the rings of light, a crumb nobody ate faded on the sand however many there were, every bubble rose to the surface at about one pace, only some fish ever changed height, and a fish let go or done with a turn sped up at an even rate, as a machine does.

## Decision

| What passes             | How                                                                                                                                                                                                                                                                                                                                                                                                 | Where                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| A current               | now and then, from one side or the other: its front reaches each place in turn, and it blows there in gusts. All that floats drifts, each as readily as it lets itself: the fish, which tilt with it, the bubbles, the crumbs, the creatures that pass by, their ink; the plants, the worms, the anemones and the seahorses lean; the snow is pushed; shreds of weed and grains are carried through | `CURRENT`, `CARRIES` in `world/sim/currents.ts`; `draw/water/current-view.ts`          |
| Plankton                | in a dark theme, sparks light along the way of a mouse or of a finger that drags, all round a press, and in the wake of a fish that darts off; a hue for the visit, thick or sparse                                                                                                                                                                                                                 | `GLOW`, `SPARK` in `world/plankton.ts`; `draw/water/plankton-view.ts`                  |
| Crumbs left on the sand | the crab comes for them more or less often, stops claws up and eats; a snail or a shrimp creeps to those near it, but where another is or goes. Every floor has a crab or a snail                                                                                                                                                                                                                   | `ANSWERS` in `seabed/life/grazing.ts`; `seabed/life/crab.ts`, `seabed/life/crawler.ts` |
| Too many of them        | puffs of murk rise off them and thin out, till enough are eaten or gone                                                                                                                                                                                                                                                                                                                             | `RISES` in `passers/murk.ts`; `MURK` in `passers/draw/ink.ts`                          |
| Bubbles                 | three kinds, the usual one, beads, large ones, in the visit's own mix; they set off gently, and some pop on their way                                                                                                                                                                                                                                                                               | `KINDS`, `BUBBLE` in `world/sim/bubbles.ts`                                            |
| A fish that starts      | eases into its pace, each in its own time, but at once if it takes fright                                                                                                                                                                                                                                                                                                                           | `smooth` in `world/easing.ts`; `habits` in `world/personality.ts`                      |
| A fish's height         | any fish goes to another now and then, a roamer often, the others seldom                                                                                                                                                                                                                                                                                                                            | `ROAM_WAIT` in `world/sim/swim.ts`                                                     |

How it is made (paths in `src/tank/`):

- **The engine knows the current, the page draws it.** What floats asks `flowAt` how hard the water flows where it is; what stands gets one Web Animation for the whole current, added to its own sway (`composite: 'add'`): no script runs for it at each frame. Chromium leans it on the page's main thread, though: about 3 % of it on a wide screen, only while a current passes.
- **A script of its own** (`water-life.ts`), fetched once the page has arrived, never in reduced motion. It lets the first current come: without it the water is calm and the rest of the tank is as before.
- **A fish is carried by as much as it swims**: held or turning, it eases out of the current as out of its own pace, so neither starts nor stops with a jolt, and it still has room for its own turn at a wall.
- **What eats does not know what a crumb is**: the seabed is handed places, and says which it ate and which it is on its way to; the engine keeps those a little longer.
- **The murk is an octopus's ink** in other colours and characters, slower: one drawing (`passers/draw/clouds.ts`), out of focus, so it reads as cloudy water and not as things.

Not chosen:

- Plankton by day: light sparks are lost in clear water, dark ones look like dirt.
- Weed or sparks behind the bar: its words would be harder to read. They keep under it.
- The whole water tinted by the crumbs: the words lie on it, and must stay readable.

## Consequences

- Everything is drawn from ranges, in characters, in pixels or in low poly: no two currents, sparks or bubbles are alike.
- For looks alone: nothing is said to a screen reader. All of it waits under the pause but the sparks, which go out, and none of it comes in reduced motion.
- Two more files for each visit with motion on: the water's script, about 3 KB gzip, and the clouds, about 4 KB, which it shares with the creatures.
- The pinned worlds (`src/tank/world/sim/seeds.test.ts`) changed on purpose: fish start gently and change height, bubbles draw more, and the test lets currents come.
- A new thing that floats asks `flowAt`; a new thing that stands takes a kind in `LEAN` (`src/tank/draw/water/current-view.ts`) and its line in `leaning` (`src/tank/seabed/draw.ts`).

## Errata

- 2027-01-02, Decision and Consequences: `draw/current-view.ts`, `draw/plankton-view.ts`, `seabed/grazing.ts`, `seabed/crab.ts`, `seabed/crawler.ts`, `draw/murk-view.ts`, `passers/ink.ts`, `passers/clouds.ts`, `src/tank/draw/current-view.ts` → `draw/water/current-view.ts`, `draw/water/plankton-view.ts`, `seabed/life/grazing.ts`, `seabed/life/crab.ts`, `seabed/life/crawler.ts`, `passers/murk.ts`, `passers/draw/ink.ts`, `passers/draw/clouds.ts`, `src/tank/draw/water/current-view.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
