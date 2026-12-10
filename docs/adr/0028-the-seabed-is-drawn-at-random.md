# ADR 0028: The seabed is drawn at random

- Status: Accepted
- Date: 2026-12-10
- Links: [ADR 0018](0018-tank-engine.md), [ADR 0027](0027-a-fish-turns-round-in-its-own-way.md), [ADR 0010](0010-accessibility-and-motion.md), [ADR 0005](0005-strict-csp-no-third-party.md)

## Context

The floor was HTML written at build time: the same dunes, two rocks, four anemones and nine stalks on every visit, and the footer a plain band under the tank (visual notes, point 7). The owner asked for a fuller and finer seabed that changes at each visit, in the site's style, with the footer set into it. Two rounds of mockups were made as for the half-turns ([ADR 0027](0027-a-fish-turns-round-in-its-own-way.md)): sheets of floors in both themes and a film. The owner chose the second on 2026-12-10, and asked for chance in the colours, the sizes, the places, which pieces show, the characters that build them and which of them move, without crowding the floor or weighing on the page.

## Decision

- **Composed once a visit**, from the visit's seed (`src/tank/seabed/compose.ts`): sand in dunes, a few scenes spread along it with open sand between, small things on the open sand, a crab that crosses now and then, far dunes, and the sediment under the footer. One seed and one width draw one floor; a new width or screen draws it again (`seabed.ts`).
- **Three scenes** (`scenes.ts`): a reef (a rock, a smaller one against it now and then, kelp behind, worms or a small coral on top, an anemone and grass at its feet; maybe a cave with eyes, a snail, a seahorse), a coral garden (two to four corals of different kinds, the tallest in the middle) and a wreck (a bottle with a message or an anchor, a clam or a scallop, maybe a starfish). The kinds come in a drawn order; one that does not fit gives way to the next. A floor whose scenes hold no anemone takes one on its open sand: the bubbles rise from them.
- **Pieces of chance** (`pieces.ts`, `creatures.ts`): each a shape that reads at a glance, its size, details and characters drawn, some turned either way. A piece stands on sand levelled under it, easing back to the dunes either side (`ground.ts`), so nothing hangs in the water or sinks unevenly.
- **A budget per screen** (`budget.ts`): every count, size range and chance in one object. A phone's floor is lighter, and its scenes may be cut at its edges.
- **Colour**: a living piece takes a hue of its own at the fish's lightness and chroma (`--fish-l`, `--fish-c`), as the anemones did; sand, rock, shells and what sank keep the theme's floor colours. The hues come from a sequence seeded from the floor's, so a change to them moves nothing.
- **Motion by chance** (`life.ts`): each living thing moves or keeps still, within the budget's share and cap, at a tempo of its own. Grass and kelp lean, tentacles sway, plumes pull in, a clam opens, eyes blink, a snail creeps, a seahorse bobs, the crab walks along the sand line. Web Animations only, as the decor ([ADR 0018](0018-tank-engine.md)): poses swap by their opacity, and nothing is written while it moves. Reduced motion leaves the seabed still and the crab away; the pause holds it ([ADR 0010](0010-accessibility-and-motion.md)).
- **In the page** (`draw.ts`): the still characters as one block of text, a span per run of classes; the solid sand and rock under them as shapes cut to their outline (`clip-path`); each living thing an element of its own. Styles through the CSSOM and text through `textContent` ([ADR 0005](0005-strict-csp-no-third-party.md)); the classes in `src/styles/seabed.css`.
- **Without JavaScript**, the page's own floor stays, still, on a band of the same sand; the script draws the seabed in its place.
- **The footer** lies in the same sand, deeper, its grains thinning round the links.

## Consequences

- The seabed costs little once drawn: it is drawn again only when its columns or its characters' width change, so once the font has loaded, and on a new width; its motions then start afresh. Measured as for [ADR 0027](0027-a-fish-turns-round-in-its-own-way.md): over 15 seconds with the CPU slowed four times in Chromium, 30 fish sent, dev and this change in turns on the same machine.

    | Screen      | Frames, dev | Frames, seabed | Main thread busy, dev | Main thread busy, seabed |
    | ----------- | ----------- | -------------- | --------------------- | ------------------------ |
    | Wide screen | 670-686     | 715-739        | 12.1-12.3 s           | 11.7-11.8 s              |
    | Phone       | 901         | 901            | 8.0-8.9 s             | 7.5-7.8 s                |

    Three runs each; the main thread's time from CDP `Performance.getMetrics` (`TaskDuration`). The phone drew every frame on both. The seabed's motions run on the compositor, as the floor's did.

- The floor's look lives in code: a new piece is a function and a place in a scene ([Recipes](../recipes.md#add-a-piece-to-the-seabed)).
- [ADR 0018](0018-tank-engine.md)'s decor, written at build time and only set moving, now holds for the far and front stalks, the rays and the surface; the floor is the seabed's.
- The visual baselines fix `Math.random`, so they show one floor; other floors are looked at by hand, on sheets of several seeds.
- Tests: `src/tank/seabed/grid.test.ts`, `pieces.test.ts` (every piece a rectangle, within its bounds, the living ones tinted) and `compose.test.ts` (one seed one floor, the budget, scenes apart, what lives stands on the sand line, an anemone on every floor, hues on the wheel); `e2e/tank-seabed.spec.ts` (drawn in the floor's place, one seed one floor, across a new width, still under reduced motion); `e2e/a11y.spec.ts` (forced colours).
