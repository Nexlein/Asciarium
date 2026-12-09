# ADR 0018: The tank's engine, a world apart from the page

- Status: Accepted
- Date: 2026-12-06
- Links: [#22](https://github.com/Nexlein/Asciarium/pull/22) (the engine), then the tank's look and its fish

## Context

- The tank shows up to 24 fish (10 on phones), each one line of text, under a strict CSP with Trusted Types: text goes in through `textContent`, styles through the CSSOM ([ADR 0005](0005-strict-csp-no-third-party.md)).
- It must stop when nobody watches it: page hidden, tank off screen, the visitor's pause. Reduced motion draws the fish once, still; without JavaScript the page shows the still decor ([ADR 0010](0010-accessibility-and-motion.md)).
- The owner chose the look on 2026-12-06 from three mocks: the tank fills the window, seen "through the glass, at night". Light falls from the surface (soft rays, a field of characters that glints, rings where the pointer passes); five planes give depth (far fish hazed and slow, the middle, the floor with rocks, kelp and anemones, the near fish, dark kelp out of focus in front); bubbles grow as they rise and pop at the surface. A fish hovered or tapped stops and shows a frosted glass card.
- He has ideas for later: feeding the fish, a link per fish. None is decided; the engine should take them without a rewrite.
- Unit tests run in Node, without a browser: motion code that reads the DOM each frame can only be tested in a browser.
- The mock ran at 18 frames a second at first, on a laptop's GPU. It reached 60 after these changes: CSS keyframes that use `var()` moved to Web Animations, blur filters and blend modes on large layers went, the light field moved from a `<pre>` to a canvas, bubbles got a cap, and layout reads left the loop.

## Decision

| Point        | Choice                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| World        | `src/tank/sim.ts`: plain data and functions, no DOM. The tank's walls, each fish's place, heading, speed and state, the bubbles, the anemones that let them out, the ripples. The renderer reads it; it never moves a fish itself                                                                                                                                                                                         |
| Units        | CSS pixels of the tank. The fish swim on three planes at three font sizes, so no single character cell fits them all; the renderer measures each fish once, and again on a resize or when the font loads                                                                                                                                                                                                                  |
| Time         | `advance(world, seconds)` runs whole steps of 1/60 s from `requestAnimationFrame`, the rest kept for the next frame. A gap longer than a quarter second (a tab in the background) moves it a quarter second only, never replayed                                                                                                                                                                                          |
| Random       | one seeded generator per world (mulberry32, a dozen lines): a test replays a path exactly; the page seeds it once per visit                                                                                                                                                                                                                                                                                               |
| Behaviour    | each fish is `cruise` (along its lane, bobbing) or `turn` (slows down, turns round at a standstill, speeds up), at a wall or once in 40 seconds or so. The held fish stops whatever its state. A new fish takes the emptiest stretch of the height, near its middle                                                                                                                                                       |
| Interactions | functions that change the world at once, the page's only way in: `hold(id)` and `release(id)` (hover, tap, focus; one fish at a time), `ripple(x, y)` (the pointer passing: light only), `tap(x, y)` (a ring, and the fish close by dart away from it)                                                                                                                                                                    |
| Bubbles      | middle and near fish blow one now and then, the newest a stream of marked ones, the anemones bursts of one to three. At most 30 at once; ordinary ones stop at 20, so the newest fish's stream always finds room. A bubble's glyph grows `.` `°` `o` `O`, `*` at the surface                                                                                                                                              |
| Who swims    | `src/tank/cast.ts`: the visitor's own fish and the newest always, on the middle plane, added first so they take the widest stretches of water; the others drawn at random from what `GET /api/fish` sends (the latest 60, `LIST_SIZE` in `server/rules.ts`), each far a quarter of the time, middle half, near a quarter. Now and then one swaps for a fish not shown, on the same plane                                  |
| Decor        | rocks, kelp, anemones, dunes and the surface are HTML written at build time, so the page without JavaScript shows them, still. The script only sets them moving, by Web Animations with concrete keyframes: one per stalk or tentacle, run by the compositor                                                                                                                                                              |
| Light field  | a `<canvas>` (decor) that draws one glyph per lit cell about 15 times a second, its alpha the light; blank under the words. A `<pre>` of 8,500 characters cost a full text layout per redraw                                                                                                                                                                                                                              |
| Renderer     | one `<span>` per fish and per bubble, built once with `textContent`; each frame sets `style.transform`, and `opacity` while a fish fades in or out (a swap). The near and middle fish swim with a wave through the body, a span per character ([ADR 0026](0026-the-fish-swim-in-twelve-places-a-beat.md)). A fish that turns swaps its text; a bubble's glyph is written only when it changes. No layout read in the loop |
| Loop         | runs only while the tank is on screen (IntersectionObserver), the page visible, the pause off and motion not reduced; otherwise everything stays where it is                                                                                                                                                                                                                                                              |

## Consequences

- The world and the cast have unit tests in Node: whole steps and a capped gap, one seed one path, a fish that stays whole inside the tank over 10,000 steps, turns at a wall, stops while held, spreads over the height, keeps its place on a resize, darts away from a tap; bubbles that grow and pop, 30 at most, room for the newest fish's; ripples that fade; a cast that always holds the own fish and the newest and swaps only the others.
- The renderer gets browser tests: the pause and reduced motion stop the frames (a frame counter, as in the portfolio's pause test); a hover or a tap holds a fish and shows its card; the page without JavaScript shows the decor.
- Each frame writes one transform per fish and per bubble, and reads no layout. The mock measured 60 frames a second at desktop and phone sizes on a laptop GPU, and at phone size with the CPU slowed four times; the desktop size at that slowdown fell to about 30, so a slow machine may need a lighter light field.
- Every layer is a renderer of one world: turning one off, or changing the look later, leaves the world as it is.
- Fish stay DOM text: hover, tap and focus come with the elements. Revisit past about 100 fish on screen, where one canvas would draw faster.
- Later ideas plug in without a rewrite:

| Idea                   | Plugs in as                                                                                                                      |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Feeding                | a `feed(x, y)` event drops food into the world; a `seek` state steers to the nearest bit. Local only: nothing reaches the server |
| A link per fish        | a field on the fish and a line on its card, no engine change. Its own step: checks, moderation, `rel="ugc"`, notices             |
| Schools, chases        | more steering rules in the same states                                                                                           |
| Sign-in to make a fish | the server only, no engine change                                                                                                |

## Errata

- 2026-12-06, Decision, Renderer: "each frame sets `style.transform` and nothing else" → "each frame sets `style.transform`, and `opacity` while a fish fades in or out (a swap)"
- 2026-12-08, Context, the look: "four planes" → "five planes", the near fish among them (`DRIFT` in `src/tank/parallax.ts`)
- 2026-12-08, Decision, Renderer: the erratum of 2026-12-06, listed only → made in the row
