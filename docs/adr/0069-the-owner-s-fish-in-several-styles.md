# ADR 0069: The owner's fish in several styles

- Status: Accepted
- Date: 2026-12-24
- Links: supersedes [ADR 0068](0068-the-owner-s-fish.md), partly; [ADR 0030](0030-the-decor-is-generated-from-rules.md), [ADR 0032](0032-ascii-and-pixel-art-mixed.md), [ADR 0027](0027-a-fish-turns-round-in-its-own-way.md)

## Context

The owner wants his fish to be the only one drawn in each of the site's styles: in characters, in pixel art, and in low poly once the site has it. Which one a visitor meets is drawn at random, as for the small creatures of the seabed. [ADR 0068](0068-the-owner-s-fish.md) drew it in characters only.

A fish is a line of characters: its width, its wave, its half-turns, its card and its picture all count on that. A drawing apart would need each of them written again.

## Decision

The styles share one line of nine characters, and each style says what its characters carry (`STYLES` in `src/tank/draw/king.ts`).

| Point            | Rule                                                                                                                                                                             |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Which style      | drawn first from the number the fish is dressed by, each as likely: a new one each time it comes, the same in the tank, on its card, in the list, in a search and on its picture |
| In pixels        | the skeleton is one drawing, 54 pixels by 21, cut in nine: each part stands in the place of its character, which keeps its room, its ink clear                                   |
| Drawn from rules | its tail, its ribs, its skull, its mouth, its teeth and its eye come from ranges, never from a list of finished fish (`src/tank/draw/skeleton.ts`)                               |
| Its colours      | its own: each letter of the drawing names one of its parts, plain, lighter or darker (`BONES`)                                                                                   |
| Its crown        | drawn as before, in any of the crown's own styles, on the top of the skull whatever its height (`Foot` in `src/tank/draw/crown.ts`)                                              |
| Its half-turns   | any fish's, but its skull turns in one piece, crown and eye with it, in every style (`head` in `src/tank/world/turns.ts`): cut in three, a skull in pixels came apart            |
| Its wave         | each part rises and falls with its character, and never leans: the columns would part                                                                                            |

Not chosen:

- A style for the visit, as the seabed's twins have: the fish comes several times in a long visit, and each time may surprise.
- One SVG for the whole fish: it would neither wave nor turn with the code every fish uses.
- The seabed's own pixel, 2 pixels of the screen (`PIXEL`): his fish changes size with its plane and on its card, so its pixels follow the line's font size, a tenth of it each.

## Consequences

- A new style is an entry of `STYLES`, its bones in the page (`src/tank/draw/glyph-element.ts`, `src/styles/tank/king.css`) and on the picture (`src/tank/card/king-picture.ts`).
- The character under a drawing is hidden by its ink, not by `visibility`: a drawing made visible inside it would show through a card hidden behind the list.
- The tones are written twice, in `king.css` and as `TONED` in `src/tank/card/download.ts`; `src/tank/css-values.test.ts` keeps them the same.
- A browser test that needs one style asks for its draw (`KING` in `e2e/tank.ts`).
