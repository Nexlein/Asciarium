# ADR 0049: A cuter shrimp that walks on its legs

- Status: Accepted
- Date: 2026-12-17
- Links: supersedes [ADR 0045](0045-pixel-creatures-from-rules.md), partly, and [ADR 0028](0028-the-seabed-is-drawn-at-random.md), partly; [ADR 0048](0048-the-seabed-s-budget-and-its-pieces-ranges.md)

## Context

The shrimp drawn from rules ([ADR 0045](0045-pixel-creatures-from-rules.md)) curled its tail down to 40-70° under level, while its legs stopped two to four rows higher. A figure stands on its lowest row, so it rested on its tail's tip, its legs in the water: the owner saw it "walk on its tail more than on its legs". He also found it too true to life and asked for a cuter, more fun look. Over several rounds of mockups he chose style "J", after pixel-art shrimp icons, on 2026-12-17.

## Decision

- **The look** (`shrimp` in `src/tank/seabed/figures.ts`, its ranges in `SHAPES.shrimp`):

| Part    | Drawn as                                                                                            |
| ------- | --------------------------------------------------------------------------------------------------- |
| Body    | thick, round and straight over its head and chest, then thinning in segments to its tail            |
| Shading | a pale back on every other segment, a darker belly, a dark line between segments, an outline        |
| Head    | a cap over it, an eye two pixels tall, its top lighter                                              |
| Feelers | two from its face, out forward and up, then arched back over its head; the inner one shorter, paler |
| Tail    | a fan at the end of its spine, banded at its edges                                                  |

- **Three ways, by share** (`SHRIMP` in `figures.ts`, beside the bottle's looks):

| Way             | Share | Drawn                                                                           | Moves                       |
| --------------- | ----- | ------------------------------------------------------------------------------- | --------------------------- |
| Long            | 0.4   | straight                                                                        | roams to and fro, two steps |
| A little curled | 0.4   | its back arched, its head end lifted just enough to keep its tail over the sand | roams to and fro, two steps |
| Curled up       | 0.2   | a C, no legs                                                                    | rests where it lies         |

- **Its feet the lowest row**: a shrimp that walks has short legs under its head, at most three pixels, its feet always its lowest row and all the rest at least a row over them, for every seed (`figures.test.ts`).
- **A curled shrimp is a still thing**: it has one pose and lies among the props (`shrimpPart` in `src/tank/seabed/scenes.ts`), so the composer never counts it among what moves and `life.ts` has nothing to roam or step. The owner allowed it to swim instead; it rests, as swimming would be a new motion on the seabed for little gain.
- **Kept**: its hue ranges, the way it faces, the shrimps' chances in `BUDGET`. Its tones are new, in the same OKLCH tone style as the other figures.

This supersedes, in [ADR 0045](0045-pixel-creatures-from-rules.md), the shrimp's look and its size, and in [ADR 0028](0028-the-seabed-is-drawn-at-random.md), that every shrimp scuttles.

## Consequences

- The shrimp is larger than its hand-drawn size: its feelers rise over its head and a curled one stands taller, up to 28 by 24 pixels (`BOUNDS` in `figures.test.ts`).
- It takes more draws than before, so the seeded floors moved, and the visual shots and the clips that show a shrimp with them.
- A walking shrimp is lifted two degrees at a time till its tail clears its feet, its body drawn again at each try: about a millisecond a shrimp, once a floor.
