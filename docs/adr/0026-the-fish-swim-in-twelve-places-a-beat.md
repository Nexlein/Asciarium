# ADR 0026: The fish swim in twelve places a beat

- Status: Superseded by [ADR 0031](0031-a-fish-swims-in-its-own-way.md), partly: the wave's shape and reach, now the fish's own body
- Date: 2026-12-09
- Links: [ADR 0018](0018-tank-engine.md), [ADR 0010](0010-accessibility-and-motion.md)

## Context

The fish glided along their lanes as rigid lines of text. The owner asked for a swimming animation (visual notes, point 11) and chose, from animated mockups, a subtle wave: each character rises and falls a little, the head barely, the tail most, the wave running from head to tail.

A character can only move on its own in its own element, and moving it changes the picture of the fish's line. Until now each fish's line was painted once and moved by its transform alone, on its own layer ([ADR 0018](0018-tank-engine.md)), so a frame painted nothing. Measured over 15 seconds with the CPU slowed four times in Chromium, with 30 fish sent (frames drawn; dev: 350 on a wide screen, 900 on a phone):

| Way                                               | Wide screen | Phone   |
| ------------------------------------------------- | ----------- | ------- |
| Each character moved at every frame               | 204-226     | 675-685 |
| The same, each character on a layer of its own    | 250         | 634     |
| The same, without the near fish's shadow          | 237         | 717     |
| Each character moved, the line never painted      | 351         | 858     |
| **Moved at twelve places a beat (this decision)** | 275-339     | 868-881 |

The style writes cost almost nothing: painting the lines again at every frame does. A layer per character costs more than it saves on a phone.

## Decision

- **The beat** is the world's (`src/tank/world/sim/swim.ts`, `beat`): it runs with the fish's pace, one beat in about 0.9 seconds at a cruise, faster as it darts off (pace counted up to twice), slower as it brakes; a held fish keeps a gentle beat. Each fish starts at its own place in it.
- **The wave** is drawn by CSS: a span per character (`swimmingSegments` in `src/tank/draw/fish/line-element.ts`) carries its share of the reach (`--reach`) and how far it beats behind the head (`--lag`); the line carries where the wave is (`--beat`); the .fish-glyph rule in `src/styles/tank/creatures.css` moves each character up and down by `0.07em * reach * sin(beat - lag)`.
- **Twelve places a beat**: the line's `--beat` moves to the next place only, so it is painted again about thirteen times a second, not sixty. A wave of about a pixel shows no steps.
- **Far fish keep still in their line**: a wave of a pixel does not show through their blur, and it would cost as much as any other.
- **The maker's preview** swims at a cruise, from the tank's frame, while its pane is open.
- **Still**: under the pause and reduced motion every line is straight, by CSS (html.still, `prefers-reduced-motion`); before the first frame, `--beat` is not set and the line is straight too.

## Consequences

- A frame now paints the near and middle fish whose wave moved to its next place: on a phone, frames stay at 16.7 ms (p95 16.8 ms, as on dev). On a wide screen, slowed four times, about a fifth of the frames are lost: worth watching if the Lighthouse check or a slow laptop says so; fewer places a beat, or the near plane only, are the next steps.
- The tank's fish lines hold a span per character; the card's and the list's lines stay one span per colour (`paint`).
- `e2e/tank-fish.spec.ts` checks that a fish's characters move, far ones whole, straight under the pause and reduced motion, and the preview's swim; `src/tank/world/sim/swim.test.ts` and `src/tank/draw/fish/line-element.test.ts` the beat and the wave.

## Errata

- 2026-12-15, Consequences, the beat and its tests: `src/tank/sim.ts`, `src/tank/sim.test.ts` → `src/tank/sim/swim.ts`, `src/tank/sim/swim.test.ts`, sim.ts split into `src/tank/sim/` ([#117](https://github.com/Nexlein/Asciarium/pull/117))
- 2026-12-15, Decision and Consequences: `src/tank/sim/swim.ts`, `src/tank/render.ts`, `src/tank/sim/swim.test.ts`, `src/tank/render.test.ts` → `src/tank/world/sim/swim.ts`, `src/tank/draw/render.ts`, `src/tank/world/sim/swim.test.ts`, `src/tank/draw/render.test.ts`, src/tank/ sorted into folders by job ([#118](https://github.com/Nexlein/Asciarium/pull/118))
- 2026-12-15, Decision: `src/styles/tank.css` → `src/styles/tank/creatures.css`, tank.css split into src/styles/tank/ ([#119](https://github.com/Nexlein/Asciarium/pull/119))
- 2026-12-24, Decision and Consequences: `src/tank/draw/render.ts`, `src/tank/draw/render.test.ts` → `src/tank/draw/line-element.ts`, `src/tank/draw/line-element.test.ts`, render.ts split by job into line-element.ts, turning-line.ts and bubbles-and-crumbs.ts beside it
- 2027-01-02, Decision and Consequences: `src/tank/draw/line-element.ts`, `src/tank/draw/line-element.test.ts` → `src/tank/draw/fish/line-element.ts`, `src/tank/draw/fish/line-element.test.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
