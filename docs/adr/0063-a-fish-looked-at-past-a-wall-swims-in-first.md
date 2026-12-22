# ADR 0063: A fish looked at past a wall swims in first

- Status: Accepted
- Date: 2026-12-22
- Links: supersedes [ADR 0018](0018-tank-engine.md), partly; [ADR 0039](0039-a-link-to-a-fish.md); [ADR 0042](0042-fish-come-and-go-their-ways.md); [#153](https://github.com/Nexlein/Asciarium/pull/153)

## Context

- The held fish stopped "whatever its state" ([ADR 0018](0018-tank-engine.md)). Written when every fish started in the tank, it came to mean a fish still coming in past a wall too ([ADR 0036](0036-the-page-arrives-from-above-the-water.md), [ADR 0042](0042-fish-come-and-go-their-ways.md)).
- Opening the list chooses the newest fish. The audit of 2026-12-22 played 400 visits in the engine: 8 seconds after the page, that fish was past a wall in 41 % of them. Held there, it never came in: its row ringed, its card at the tank's edge, and no fish beside it.

## Decision

| Point            | Choice                                                                                                                                 |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Past a wall      | a fish looked at swims on in, as if it were not, and brakes once the whole of it is in the tank (`swim`, `src/tank/world/sim/swim.ts`) |
| Its card         | shows at once and follows it in, its row ringed: the visitor's choice is answered without a wait                                       |
| Under a mouse    | the same for one half in sight: it goes on under the mouse, and stops at the wall it came past                                         |
| Elsewhere        | held as before: braking where it is, a turn, a dive or a fall under way paused                                                         |
| A fish of a link | unchanged: awaited, and held only once in sight ([ADR 0039](0039-a-link-to-a-fish.md))                                                 |

## Consequences

- For the seconds it swims in, the card stands at the tank's edge ahead of its fish.
- No swap takes it out meanwhile, as any fish held; the pause and reduced motion bring it in at once.
- Tests: `src/tank/world/sim/entering.test.ts`.
