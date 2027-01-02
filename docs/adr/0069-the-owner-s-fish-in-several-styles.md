# ADR 0069: The owner's fish in several styles

- Status: Superseded by [ADR 0075](0075-low-poly.md), partly: a third style, low poly, for his fish and for its crown
- Date: 2026-12-24
- Links: supersedes [ADR 0010](0010-accessibility-and-motion.md), [ADR 0066](0066-on-a-phone-the-water-comes-first.md) and [ADR 0068](0068-the-owner-s-fish.md), partly; [ADR 0030](0030-the-decor-is-generated-from-rules.md), [ADR 0032](0032-ascii-and-pixel-art-mixed.md), [ADR 0027](0027-a-fish-turns-round-in-its-own-way.md)

## Context

The owner wants his fish to be the only one drawn in each of the site's styles: in characters, in pixel art, and in low poly once the site has it. Which one a visitor meets is drawn at random, as for the small creatures of the seabed. [ADR 0068](0068-the-owner-s-fish.md) drew it in characters only.

Its "Owner" tag, written as large as the name it follows ([ADR 0068](0068-the-owner-s-fish.md)), drew the eye before the name did; but no text is under 14 px on a phone ([ADR 0010](0010-accessibility-and-motion.md)).

A fish is a line of characters: its width, its wave, its half-turns, its card and its picture all count on that. A drawing apart would need each of them written again.

## Decision

The styles share one line of nine characters, and each style says what its characters carry (`STYLES` in `src/tank/draw/king/king.ts`).

| Point            | Rule                                                                                                                                                                                                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Which style      | drawn first from the number the fish is dressed by, each as likely: a new one each time it comes, the same in the tank, on its card, in the list, in a search and on its picture                                                                                                                 |
| In pixels        | the skeleton is one drawing, 54 pixels by 19, cut in nine: each part stands in the place of its character, which keeps its room, its ink clear                                                                                                                                                   |
| Drawn from rules | its tail, its ribs, its skull, its gill, its jaw, its teeth or none, and its eye come from ranges, never from a list of finished ones (`src/tank/draw/king/skeleton.ts`). The skull is a fish's, a wedge pointed at its snout, its back bowed out or in: a round one with teeth looked human     |
| Its colours      | its own: each letter of the drawing names one of its parts, plain, lighter or darker, in the motifs' tones (`LETTERS`)                                                                                                                                                                           |
| Its crown        | drawn as before, in any of the crown's own styles, on the top of the skull whatever its height, a little back (`Foot` in `src/tank/draw/king/crown.ts`)                                                                                                                                          |
| Its half-turns   | any fish's, but its skull turns in one piece, crown and eye with it, behind the neck it holds to (`head` in `src/tank/world/turns.ts`): cut in three, a skull in pixels came apart. A scramble alone still takes it by characters: it settles them one by one, the skull's last strokes included |
| Its wave         | each part rises and falls with its character and bends with the wave's slope (`--slope`), so the spine runs on; it never leans, its columns would part. The skull moves as one piece                                                                                                             |
| Its meals        | its jaw drops a pixel on a crumb, where a mouth in characters is shown the other way round                                                                                                                                                                                                       |
| Its tag          | in the tank, four fifths of the name it follows (`TAG` in `src/tank/draw/fish/fish-sizes.ts`): under 14 px on a phone, the one text that is, as its card repeats it at 14 px                                                                                                                     |

Not chosen:

- A style for the visit, as the seabed's twins have: the fish comes several times in a long visit, and each time may surprise.
- One SVG for the whole fish: it would neither wave nor turn with the code every fish uses.
- The seabed's own pixel, 2 pixels of the screen (`PIXEL`): his fish changes size with its plane and on its card, so its pixels follow the line's font size, a tenth of it each.

## Consequences

- A drawn style is a bone of flat shapes for each character (`Drawing` in `src/tank/draw/king/skeleton.ts`): the page and the picture draw any, so a new one is what draws it and an entry of `STYLES` ([recipe](../recipes.md#add-a-style-to-the-owners-fish)).
- The character under a drawing is hidden by its ink, not by `visibility`: the drawing would then ask to be visible itself, and still show when the list hides the card.
- The tones are written twice, in `src/styles/tank/creatures.css` and as `TONED` in `src/tank/picture/canvas.ts`; `src/tank/css-values.test.ts` keeps them the same.
- A browser test that needs one style asks for its draw (`KING` in `e2e/tank.ts`).

## Errata

- 2027-01-01, Consequences: `src/tank/card/king-picture.ts` → `src/tank/picture/canvas.ts`, what paints a picture sorted into a folder of its own ([ADR 0087](0087-share-and-take-a-fish-away.md))
- 2027-01-02, Decision and Consequences: `src/tank/draw/king.ts`, `src/tank/draw/skeleton.ts`, `src/tank/draw/crown.ts`, `src/tank/draw/fish-sizes.ts` → `src/tank/draw/king/king.ts`, `src/tank/draw/king/skeleton.ts`, `src/tank/draw/king/crown.ts`, `src/tank/draw/fish/fish-sizes.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
