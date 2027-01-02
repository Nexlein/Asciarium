# ADR 0027: A fish turns round in its own way

- Status: Accepted
- Date: 2026-12-09
- Links: [ADR 0018](0018-tank-engine.md), [ADR 0026](0026-the-fish-swim-in-twelve-places-a-beat.md), [ADR 0010](0010-accessibility-and-motion.md)

## Context

A fish turned round by slowing to a stop and swapping its text for the mirrored one, the same for every fish. The owner asked for half-turns where each character moves on its own (visual notes, point 4), chose eight from animated mockups, and asked that every fish keep its own way of turning, with chance in each turn, so no two turns look the same. The ranges were set on a sheet of each turn at both ends of its chances, on the shortest fish and the longest, then slowed by half again at the owner's word.

## Decision

- **A personality** per fish, read from its id (`src/tank/world/personality.ts`, a 32-bit FNV-1a hash), the same on every screen and visit. For now it holds the turn's style; each style goes to a fair share of fish.
- **Eight styles** (`src/tank/world/turns.ts`): a train in a U (up or down, the way there is room for), a stacked train (back onto its line), a train in depth (toward the viewer or away, nearer bigger and lower, farther smaller and hazed), a ribbon and a pivot (about a point of the body, head first or all at once), a snap (a hop, flipped at its top, a squash on landing), a scramble (each character flickers through the fish alphabet and settles turned, the new head first on the whole) and a leapfrog (each character jumps over the others, head first).
- **Chance in every turn**, within ranges (`RANGES`), in em of the font and in seconds: the way, the curve, the speed, where the body twists, when and how often each character moves. A turn lasts 0.6 to 4.5 seconds, a train 2.2 to 4.5 whatever the fish's length.
- **Pure poses**: `drawTurn` draws a turn as it starts, from the world's seeded generator; `poseOf` gives each character's place, scale, depth, haze and glow at any time. A turn starts as the straight fish and ends as the fish turned round, exactly, so nothing jumps; `src/tank/world/turns.test.ts` holds every style to that, to its bounds and times, and to no character moving two widths in a frame.
- **The world** (`src/tank/world/sim/swim.ts`, `src/tank/world/sim/turning.ts`) keeps the fish where its turn started, coasting to a stop (`COAST`); at its end the fish takes the place and line the turn ends on, faces round and swims off from rest. It turns at a wall as far before it as it coasts (a dash too) and its turn reaches ahead (`aheadOf`), at most a quarter of the way across, so a tank too narrow does not keep it turning on the spot; of its own accord, only where the turn ends inside the tank. At a wall, a turn that would cross one (the fish caught by it, or a tank too narrow) is a snap instead. Held, a turn waits where it is, but a snap or a scramble ends at once, half done they would look broken; a tap gives up a turn where the fish is, which darts away; a new size gives up a turn drawn for the old one; the pause and reduced motion end every turn at once (`settleWorld`). The card keeps clear of the box its characters take (`lineBox`).
- **The page** (`src/tank/draw/fish/turning-line.ts`): a turning fish, a far one too, has a span per character, each moved by its transform, stacked, and a part of its own, so a scrambled character takes the colour of the one it shows (`turnLooks`, `turnAt`); only what changed is written. Each turning character is a layer of its own, so a move does not paint its fish again; its haze and glow are drawn in steps (`HAZE_STEPS`, `FLASH_STEPS`) and its depth on three planes, so they paint it again a few times a turn, not at each frame. The side going back is hazed into the water by CSS (.fish-hazed in `src/styles/tank/creatures.css`).

## Consequences

- A turn costs frames while it lasts. Measured over 15 seconds with the CPU slowed four times in Chromium, 30 fish sent, dev and this branch in turns on the same machine (frames drawn; 1 to 2 fish turning at a time):

    | Screen      | Dev     | Turns   |
    | ----------- | ------- | ------- |
    | Wide screen | 161-178 | 147-158 |
    | Phone       | 720-747 | 587-619 |

    The main thread works about a millisecond more a frame (script, style, layout), and a dev frame already takes about 17.5 ms on a phone slowed four times, so a little more loses whole frames. Writing the turns half as often, dropping the far fish's blur or the shadows while they turn did not help; a layer per character took the paints away (186 in 10 seconds on dev, 1,066 before, 408 after). Fewer turns at a time, or the far fish turning the plain way, are the next steps if a slow phone says so.

- The personality may hold other ways of a fish later: a new field, read from the same hash.
- Tests: `src/tank/world/turns.test.ts` (every style, both ends of its ranges, short and long fish), `src/tank/world/sim/turning.test.ts` (each style from either wall, darting or caught by it, in a tank too narrow: no character past a wall, no jump; held, the pause, a tap, a new size, the card's box), `src/tank/draw/fish/turning-line.test.ts` (a turn as drawn reads as the fish facing round), `e2e/tank-fish.spec.ts` (characters move as a fish turns; none moved under the pause).

## Errata

- 2026-12-13, Decision, the world: `endTurns` → `settleWorld`, renamed as it also ends a dive and brings a fish past a wall into the tank ([ADR 0035](0035-three-ways-into-the-water.md))
- 2026-12-15, Consequences, the world and its tests: `src/tank/sim.ts`, `src/tank/sim.test.ts` → `src/tank/sim/swim.ts` and `turning.ts`, `src/tank/sim/turning.test.ts`, sim.ts split into `src/tank/sim/` ([#117](https://github.com/Nexlein/Asciarium/pull/117))
- 2026-12-15, Decision and Consequences: `src/tank/personality.ts`, `src/tank/turns.ts`, `src/tank/turns.test.ts`, `src/tank/sim/swim.ts`, `src/tank/sim/turning.ts`, `src/tank/render.ts`, `src/tank/sim/turning.test.ts`, `src/tank/render.test.ts` → `src/tank/world/personality.ts`, `src/tank/world/turns.ts`, `src/tank/world/turns.test.ts`, `src/tank/world/sim/swim.ts`, `src/tank/world/sim/turning.ts`, `src/tank/draw/render.ts`, `src/tank/world/sim/turning.test.ts`, `src/tank/draw/render.test.ts`, src/tank/ sorted into folders by job ([#118](https://github.com/Nexlein/Asciarium/pull/118))
- 2026-12-15, Decision: `src/styles/tank.css` → `src/styles/tank/creatures.css`, tank.css split into src/styles/tank/ ([#119](https://github.com/Nexlein/Asciarium/pull/119))
- 2026-12-24, Decision and Consequences: `src/tank/draw/render.ts`, `src/tank/draw/render.test.ts` → `src/tank/draw/turning-line.ts`, `src/tank/draw/turning-line.test.ts`, render.ts split by job into line-element.ts, turning-line.ts and bubbles-and-crumbs.ts beside it
- 2027-01-02, Decision and Consequences: `src/tank/draw/turning-line.ts`, `src/tank/draw/turning-line.test.ts` → `src/tank/draw/fish/turning-line.ts`, `src/tank/draw/fish/turning-line.test.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
