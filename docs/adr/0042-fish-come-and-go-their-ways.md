# ADR 0042: Fish come and go their ways

- Status: Accepted
- Date: 2026-12-14
- Links: [ADR 0018](0018-tank-engine.md), [ADR 0035](0035-three-ways-into-the-water.md), [ADR 0036](0036-the-page-arrives-from-above-the-water.md)

## Context

Every 25 to 40 seconds, one fish of the cast faded out where it swam as another faded in where it swam. On a busy tank, few visitors saw it: the owner asked whether the fish rotated at all. They asked for a swap to be seen, one fish leaving by a side of the tank and another coming in, sooner, with more chance in it, reusing the ways the first cast comes in (2026-12-14).

## Decision

| Point          | Choice                                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| How often      | every 15 to 30 seconds of the world's time (`SWAP_WAIT`, `src/tank/world/school/school.ts`); still none while the list is open                                                                                                                                                                                                                                                                                            |
| Leaving        | a way drawn at each swap (`planExit`, `src/tank/world/ways/exits.ts`): out past the wall nearer to it, turning round first if it faces away; up into the glare of the surface or down to the floor as it fades; or a fade where it swims                                                                                                                                                                                  |
| Past a wall    | the likeliest way, for a fish out within `EXIT.side` seconds at `EXIT_RUSH` times its cruise (`src/tank/world/sim/swim.ts`): a slow far fish in the middle of a wide tank would take a minute, so it leaves another way. Out once nothing of it shows                                                                                                                                                                     |
| On its way out | no move, no roam, no crumb, no tap's dash; past a wall, no turn but toward it, and one still coming in past it turns back unseen; up or down, a turn at a wall as ever; nobody holds it: out of the cast, it is not looked at, by a mouse, a finger or the list                                                                                                                                                           |
| Coming in      | a way of the first cast, drawn the same (`planEntries`, `src/tank/world/ways/descent.ts`): past a wall, alone; appearing; diving in from the surface (the sky long gone, a fall is a dive); rising from the floor                                                                                                                                                                                                         |
| Safe           | a fish still in sight `OUT_MOST` seconds after it started out past a wall (a tank grown wider meanwhile) fades where it is; held still, every way ends at once, as fades did                                                                                                                                                                                                                                              |
| Pure           | the ways are drawn by `src/tank/world/ways/exits.ts` and `src/tank/world/ways/descent.ts`, a swap's from the world's seeded generator ([ADR 0018](0018-tank-engine.md)), the first cast's and the made fish's from the page's random, and handed to the school by the page (`Ways`, `src/tank/world/school/comings.ts`); without them, as in most of its tests, a school fades fish in and out where they swim, as before |

## Consequences

- A swap is seen: about half leave by a side, at an even hurry, the rest go up, down or fade; the coming fish takes a second or two to be in sight.
- Up to two fish may leave at once: a slow exit past a wall still under way when the next swap comes.
- The visitor's own fish arriving pushes a fish out by the same ways.
- Tests: `src/tank/world/ways/exits.test.ts`, `src/tank/world/sim/leaving.test.ts`, `src/tank/world/school/school.test.ts`, `e2e/tank-swap.spec.ts`.

## Errata

- 2026-12-15, Decision, Past a wall, and Consequences, the tests: `src/tank/sim.ts`, `src/tank/sim.test.ts` → `src/tank/sim/swim.ts`, `src/tank/sim/leaving.test.ts`, sim.ts split into `src/tank/sim/` ([#117](https://github.com/Nexlein/Asciarium/pull/117))
- 2026-12-15, Decision, How often, Leaving, Past a wall, Coming in and Pure, and Consequences: `src/tank/school.ts`, `src/tank/exits.ts`, `src/tank/sim/swim.ts`, `src/tank/descent.ts`, `src/tank/exits.test.ts`, `src/tank/sim/leaving.test.ts`, `src/tank/school.test.ts` → `src/tank/world/school.ts`, `src/tank/world/exits.ts`, `src/tank/world/sim/swim.ts`, `src/tank/world/descent.ts`, `src/tank/world/exits.test.ts`, `src/tank/world/sim/leaving.test.ts`, `src/tank/world/school.test.ts`, src/tank/ sorted into folders by job ([#118](https://github.com/Nexlein/Asciarium/pull/118))
- 2026-12-19, Pure: the ways are drawn by `src/tank/world/exits.ts` and `src/tank/world/descent.ts` → the ways are drawn by `src/tank/world/exits.ts` and `src/tank/world/descent.ts`, a swap's from the world's seeded generator ([ADR 0018](0018-tank-engine.md)), the first cast's and the made fish's from the page's random ([#137](https://github.com/Nexlein/Asciarium/pull/137))
- 2027-01-02, Decision, Pure: handed to the school by the page (`Ways`, `src/tank/world/school.ts`) → handed to the school by the page (`Ways`, `src/tank/world/school/comings.ts`)
- 2027-01-02, Decision and Consequences: `src/tank/world/school.ts`, `src/tank/world/exits.ts`, `src/tank/world/descent.ts`, `src/tank/world/exits.test.ts`, `src/tank/world/school.test.ts` → `src/tank/world/school/school.ts`, `src/tank/world/ways/exits.ts`, `src/tank/world/ways/descent.ts`, `src/tank/world/ways/exits.test.ts`, `src/tank/world/school/school.test.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
