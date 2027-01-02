# ADR 0070: The owner's fish never swims the same

- Status: Accepted
- Date: 2026-12-24
- Links: supersedes [ADR 0018](0018-tank-engine.md), partly; [ADR 0068](0068-the-owner-s-fish.md), [ADR 0069](0069-the-owner-s-fish-in-several-styles.md); an exception to [ADR 0027](0027-a-fish-turns-round-in-its-own-way.md), [ADR 0031](0031-a-fish-swims-in-its-own-way.md) and [ADR 0038](0038-feeding-the-fish.md)

## Context

Every fish keeps one personality, read from its id: its half-turn, its swim, its appetite. A visitor knows a fish by it. The owner wants the opposite for his: every way of turning, changing each time, and an entrance worth a king's.

## Decision

| Point          | Rule                                                                                                                                                                                                                                                           |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Its ways       | read from its id and from the number it is dressed by, drawn anew each time it comes: its speed, its body, its gait, its path, its rare moves, its appetite (`personalityOf` in `src/tank/world/personality.ts`)                                               |
| Its half-turns | no style of its own: one of the eight, drawn after each turn for the next (`nextStyle` in `src/tank/world/sim/turning.ts`), so the room it needs at a wall is known ahead                                                                                      |
| How often      | round of its own accord more often than the others (`OWNERS_WANDER`), so a visit of a minute or two shows several styles                                                                                                                                       |
| Its entrance   | a trail of gold bubbles from all along its back, once half of it is past the wall, or at once where it fades in, how many and how close drawn each time (`FANFARE` and `BUBBLE.wait` in `src/tank/world/sim/bubbles.ts`)                                       |
| Its bubbles    | gold ever after, now and then as the others' (the `bubble-gold` class in `src/styles/tank/creatures.css`); like the newest fish's, they always find room: 50 bubbles at once at most, where 30 ([ADR 0018](0018-tank-engine.md)) lost one in five of the trail |

Under reduced motion and in a tank held still, no bubble rises, as for any fish, and no trail is kept for later; an arrival cut short lets it go on. In a tank held still, it swims from the start, and starts below the words: behind them, it would stay hidden. So do the visitor's own fish and one asked for by its link (`Ways.highest` in `src/tank/world/school/comings.ts`).

Not chosen:

- A style drawn as the turn starts: a fish must know how far ahead its turn reaches before it meets the wall.
- Ways of its own, drawn from ranges no other fish has: it would stand out by swimming oddly, where its look, its crown and its gold already tell it.
- An entrance on a fixed count of bubbles, or a drawn banner: the same each time, or a thing to read in a tank that has none.

## Consequences

- `Personality.turn` may be missing, for this fish alone; what turns a fish reads the style the swimmer carries (`Swimmer.style`).
- The other fish swim as before, to the draw: `src/tank/world/sim/seeds.test.ts` pins whole worlds.
- The number that dresses it now moves it too: a test that asks for one style of drawing (`KING` in `e2e/tank.ts`) gets one way of swimming with it.

## Errata

- 2027-01-02, Decision: (`Ways.highest` in `src/tank/world/school.ts`) → (`Ways.highest` in `src/tank/world/school/comings.ts`)
