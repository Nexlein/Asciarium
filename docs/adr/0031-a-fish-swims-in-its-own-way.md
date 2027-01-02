# ADR 0031: A fish swims in its own way

- Status: Superseded by [ADR 0086](0086-the-water-is-alive.md), partly: which fish go to other heights
- Date: 2026-12-11
- Links: [ADR 0026](0026-the-fish-swim-in-twelve-places-a-beat.md), [ADR 0027](0027-a-fish-turns-round-in-its-own-way.md), [ADR 0018](0018-tank-engine.md)

## Context

Every fish swam the same way: the same wave through the body, the same beat, an even pace along a lane, bobbing gently. Only its speed, its plane and its turn told it from the others. The owner asked for fish that swim in different ways, at different speeds, along different paths, with chance in every part of the move, so the tank keeps looking alive. Two animated mockups set the looks: the first showed too little, the second added a tilt as a fish climbs, a lean of each character with the wave, bodies further apart and paths less regular. Four of its faults were fixed before the code: fish clumped into three bands of height, a short fish's lean read as italics, the tail-only body moved too little, and the tilt was too faint.

## Decision

- **The personality** (`src/tank/world/personality.ts`) now holds a swim beside the turn, drawn from the same hash of the fish's id, so it is the same on every screen and visit. Each kind goes to a fair share of fish, and every number is drawn within a range (`BODIES`, `DRAWN`), so no two fish swim alike.
- **What it holds**:
    - an energy, 0 to 1, that sets the fish's speed and its beat: a lively fish goes quicker and beats faster, a far one slower as before (`DEPTH_SPEED`);
    - a body: supple (the wave through the whole fish), tail-only (the head still, the tail most), quiver (small and quick) or stiff (barely bending, beating quickly);
    - a gait: steady, strokes (a burst, then a glide) or rests (now and then it all but stops);
    - a path: level, waves (a wide rise and fall, with a second kick in it) or roams (it moves to other heights now and then, smoothly); each about a height it likes, anywhere from the top to the bottom of the tank, so fish do not swim in bands;
    - a tilt: the nose up as the fish climbs, down as it dives, eased and capped;
    - a mood: two slow cycles that make the fish a little quicker or slower over a minute or so;
    - two rare moves of four, every 30 to 80 seconds or so: a sprint, a pause, a hop, or a few bubbles at once (not on the far plane, where bubbles would be lost in the haze: a far fish makes its other move);
    - its habits: how often it turns round of its own accord (once in 20 to 90 seconds), how quickly it speeds up from rest and how hard it darts off a tap, both with its energy;
    - a stroke's own burst and glide, and how quickly its pace eases from one stride to the next.

    These last two were drawn after a review of what in a fish's movement was still the same for every fish; they come last in the draw, so every fish keeps the swim it had before them.

- **Where it goes, and how it swims, apart**: the world (`src/tank/world/sim/swim.ts`) decides where a fish goes (its line, its roam, a hop, its pace), the page (`src/tank/draw/fish/render.ts`, `src/tank/draw/fish/line-element.ts`) only how it looks (the wave of its body, the lean, the tilt). A fish that later decides for itself where to go, hungry or in a school, will replace the first part only.
- **The page**: the wave follows the fish's body (`waveOf`); each character leans with the wave's slope (`leanOf`), less on a short fish, 15 degrees at most; the wave swings less as the fish slows and more as it darts (`swingOf`), written only as the wave moves to its next place; the whole line tilts with the pitch (`place`).
- **Held, turning, a tap, the pause**: a held or turning fish neither roams, changes its gait nor starts a move, and levels out; held mid-hop, it sinks back as it brakes, so it stays under a mouse kept still. A tap or a sprint ends a pause and starts a stroke anew, so a gliding or resting fish darts off as hard as any. A roam waits for a move to end, and a turn counts a hop's lift, so a fish stays in the tank. Under the pause and reduced motion every line is straight, as before, the lean and the tilt too.
- **The maker's preview** swims the plain way (`PLAIN_SWIM`) until the fish has an id, and so a personality.

## Consequences

- The tank looks alive at every moment: fish slow down, glide, pause, climb, hop, at their own heights and speeds, all different, all from the id.
- The lean costs frames on a slow wide screen. Measured over 15 seconds with the CPU slowed four times in Chromium, 30 fish sent, the branch this one starts from and this branch in turns on the same machine (frames drawn; on a wide screen the mean of five runs, three times, on a phone each run):

    | Screen      | Before  | This branch | Without the lean |
    | ----------- | ------- | ----------- | ---------------- |
    | Wide screen | 239-260 | 205-207     | 216-236          |
    | Phone       | 693-879 | 695-866     |                  |

    A phone shows fewer fish and loses nothing that stands out from the noise; a rotated character costs more to draw than a moved one. The lean on the near plane only, or no lean on a wide screen slowed down, are the next steps if a slow laptop says so.

- The mechanics tests give their fish the plain swim, so they measure the world's own ways and not a personality.
- Tests: `src/tank/world/personality.test.ts` (the same for the same id, a fair share of each turn, gait and path, heights all over the tank, energy, every setting in range), `src/tank/world/sim/swim.test.ts` (strokes, rests, mood, waves, roams, tilt, moves, habits, held mid-hop, a tap from a glide or a rest, levelled under the pause, no jump in a crowded tank), `src/tank/draw/fish/line-element.test.ts` (the wave of a body, the lean, the swing), `e2e/tank-fish.spec.ts` (no character leaning and no fish tilted under the pause and reduced motion).

## Errata

- 2026-12-15, Consequences, where it goes and its tests: `src/tank/sim.ts`, `src/tank/sim.test.ts` → `src/tank/sim/swim.ts`, `src/tank/sim/swim.test.ts`, sim.ts split into `src/tank/sim/` ([#117](https://github.com/Nexlein/Asciarium/pull/117))
- 2026-12-15, Decision and Consequences: `src/tank/personality.ts`, `src/tank/sim/swim.ts`, `src/tank/render.ts`, `src/tank/personality.test.ts`, `src/tank/sim/swim.test.ts`, `src/tank/render.test.ts` → `src/tank/world/personality.ts`, `src/tank/world/sim/swim.ts`, `src/tank/draw/render.ts`, `src/tank/world/personality.test.ts`, `src/tank/world/sim/swim.test.ts`, `src/tank/draw/render.test.ts`, src/tank/ sorted into folders by job ([#118](https://github.com/Nexlein/Asciarium/pull/118))
- 2026-12-24, Decision and Consequences: `src/tank/draw/render.ts` → the same and `src/tank/draw/line-element.ts`; `src/tank/draw/render.test.ts` → `src/tank/draw/line-element.test.ts`, render.ts split by job into line-element.ts, turning-line.ts and bubbles-and-crumbs.ts beside it
- 2027-01-02, Decision and Consequences: `src/tank/draw/render.ts`, `src/tank/draw/line-element.ts`, `src/tank/draw/line-element.test.ts` → `src/tank/draw/fish/render.ts`, `src/tank/draw/fish/line-element.ts`, `src/tank/draw/fish/line-element.test.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
