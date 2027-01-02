# ADR 0049: A cuter shrimp that walks on its legs

- Status: Accepted
- Date: 2026-12-17
- Links: supersedes [ADR 0045](0045-pixel-creatures-from-rules.md), partly, and [ADR 0028](0028-the-seabed-is-drawn-at-random.md), partly; [ADR 0048](0048-the-seabed-s-budget-and-its-pieces-ranges.md)

## Context

The shrimp drawn from rules ([ADR 0045](0045-pixel-creatures-from-rules.md)) curled its tail down to 40-70° under level, while its legs stopped two to four rows higher. A figure stands on its lowest row, so it rested on its tail's tip, its legs in the water: the owner saw it "walk on its tail more than on its legs". He also found it too true to life and asked for a cuter, more fun look. Over several rounds of mockups he chose style "J", after pixel-art shrimp icons, on 2026-12-17.

## Decision

- **The look** (`shrimp` in `src/tank/seabed/figures/shrimp.ts`, its ranges in `SHAPES.shrimp`):

| Part    | Drawn as                                                                                                                                                                                                                                                                             |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Body    | thick, round and straight over its head and chest, then thinning in segments to its tail                                                                                                                                                                                             |
| Shading | a pale back on every other segment, a darker belly, a dark line between segments, an outline                                                                                                                                                                                         |
| Head    | a cap over it, an eye two pixels tall, its top lighter                                                                                                                                                                                                                               |
| Feelers | two from its face, out forward and up, then arched back over its head, the inner one shorter; curled up, low and swept forward, the inner one straight to `apart` rows under the outer one's end, never one beak; the inner one darker, so one of them shows on either theme's water |
| Tail    | a fan at the end of its spine, banded at its edges                                                                                                                                                                                                                                   |
| Legs    | a mid tone, lighter than its outline and darker than its belly, so they stand out from both themes' water                                                                                                                                                                            |

- **Three ways, by share** (`SHRIMP` in `figures/shrimp.ts`):

| Way             | Share | Drawn                                                                                                          | Moves                       |
| --------------- | ----- | -------------------------------------------------------------------------------------------------------------- | --------------------------- |
| Long            | 0.4   | straight                                                                                                       | roams to and fro, two steps |
| A little curled | 0.4   | its back arched, its head end lifted just enough to keep its tail no lower than its belly                      | roams to and fro, two steps |
| Curled up       | 0.2   | a C, no legs, its feelers swept forward and spread, so it reads neither as a sitting rabbit nor as a kiwi bird | rests where it lies         |

- **Its feet the lowest row**: a shrimp that walks has short legs under its head, at most three pixels, its feet always its lowest row, and nothing of its body or tail lower than its belly, over many seeds and with every range at its ends (`figures.test.ts`).
- **Its legs show**: one tone serves both themes, so it sits between the dark water and the light. Its tone as written stands out at 2.83:1 or more, at every hue a shrimp takes, from the deep water and the far dunes of each theme; about 2.9:1 is the most a single tone reaches on both. A floor's stray (`STRAY` in `src/tank/pixel-art/dyes.ts`) takes it to about 2.36:1 at worst, on Midnight's dunes, and the test holds every hue at each end of that stray to 2.3:1 or more (`tests/tokens.test.ts`).
- **A curled shrimp is a still thing**: it has one pose and lies among the props (`shrimpPart` in `src/tank/seabed/parts.ts`), so the composer never counts it among what moves and `life.ts` has nothing to roam or step. The owner allowed it to swim instead; it rests, as swimming would be a new motion on the seabed for little gain.
- **Kept**: its hue ranges, the way it faces, the shrimps' chances in `BUDGET`. Its tones are new, in the same OKLCH tone style as the other figures.

This supersedes, in [ADR 0045](0045-pixel-creatures-from-rules.md), the shrimp's look and its size, and in [ADR 0028](0028-the-seabed-is-drawn-at-random.md), that every shrimp scuttles.

## Consequences

- The shrimp is larger than its hand-drawn size: its feelers rise over its head or reach out before it, up to 28 by 21 pixels (`BOUNDS` in `figures.test.ts`).
- It takes more draws than before, so the seeded floors moved, and the visual shots and the clips that show a shrimp with them.
- A little curled shrimp's head end is lifted in steps of two degrees, up to 50 (`HEAD_LIFT`), the least step that clears found by halves, as a shrimp lifted more clears too. Today's ranges need 40° at most; should a range ever need more than 50, the shrimp keeps the cap's lift and the test with every range at its ends fails. Measured on the dev laptop, in Node: about 1.8 ms a shrimp on average, 2.5 ms a little curled, once a floor.

## Errata

- 2027-01-02, Decision: (`SHRIMP` in `figures.ts`, beside the bottle's looks) → (`SHRIMP` in `figures/shrimp.ts`)
- 2027-01-02, Decision: (`shrimpPart` in `src/tank/seabed/scenes.ts`) → (`shrimpPart` in `src/tank/seabed/parts.ts`)
- 2027-01-02, Decision: `src/tank/seabed/figures.ts` → `src/tank/seabed/figures/shrimp.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
