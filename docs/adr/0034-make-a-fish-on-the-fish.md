# ADR 0034: A fish is made on the fish, its colours from swatches

- Status: Superseded by [ADR 0047](0047-motion-from-named-ranges.md), partly: the hues of a fish drawn at random
- Date: 2026-12-12
- Links: supersedes [ADR 0014](0014-a-free-hue-per-part.md), [ADR 0022](0022-make-a-fish-in-the-page.md) and [ADR 0025](0025-each-hue-as-vivid-as-srgb-holds-it.md), partly; [ADR 0010](0010-accessibility-and-motion.md), [ADR 0032](0032-ascii-and-pixel-art-mixed.md), [ADR 0033](0033-links-on-a-fish.md)

## Context

The maker of [ADR 0022](0022-make-a-fish-in-the-page.md) put a small preview on top and two tabs under it, the fish and its links. The fish's tab was one long form: the name, then for each part its shapes, a hue slider from 0 to 359 and a "No colour" box, then the sizes. On a phone the preview sat a long scroll away from the control that changed it.

The owner asked for a maker that feels like playing with the fish rather than filling a form, and chose its shape over three rounds of mock-ups (2026-12-12): the fish itself as the way to move between parts; the links behind an icon, not a word; a name that looks clickable; a fish that moves.

The hue slider was weighed against swatches:

| Option                              | Verdict                                                                                                                                              |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Keep the slider, 360 hues           | no: neighbouring hues look the same; a small thumb on a phone; read as a name and a number, but the names cover only eight bands                     |
| A swatch per named colour, then ink | chosen: one tap, each choice read by its name, every one seen at once; the eight bands of the colour names ([ADR 0014](0014-a-free-hue-per-part.md)) |
| More swatches, shades between names | not now: two swatches with one name would read the same to a screen reader                                                                           |

## Decision

| Point       | Choice                                                                                                                                                                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The top     | the fish, large, as it will swim; its tail, body and eye each a tab, its word over it (`src/tank/maker/maker-stage.ts`); the mouth follows the body and is no tab. Under it the name, between the links' tab and the die        |
| Tabs        | one tab list: the three parts, then the links, an icon by the name that the list owns (`aria-owns`); one Tab stop, the arrows, Home and End (`src/tank/maker/tabs.ts`)                                                          |
| The panels  | under the top, the panel of the tab shown: a part's shapes, the body's size, the part's colour; the links' fields ([ADR 0033](0033-links-on-a-fish.md))                                                                         |
| Colours     | eight swatches, the middle hue of each named band (`SWATCHES` in `src/tank/colours/colours.ts`), then No colour, the ink: native radios read by the colour's name. A fish drawn at random takes its hues from the swatches only |
| Same colour | a toggle in each colour group (`aria-pressed`): pressed, every part takes the colour shown, and a colour picked then goes to all; Surprise me lets it go                                                                        |
| The name    | in the top, in sight in every tab; a pencil beside it, and as it is typed its count in the pencil's place                                                                                                                       |
| Icons       | the links', the die and the same colour drawn in pixel art, in the colour of the text around them ([ADR 0032](0032-ascii-and-pixel-art-mixed.md); `src/tank/pixel-art/icons.ts`)                                                |
| Motion      | the fish swims on the spot and blinks while the pane is open; a part changed pops; the die rolls. Held still, the fish stays straight; under reduced motion, nothing moves ([ADR 0010](0010-accessibility-and-motion.md))       |
| The data    | unchanged: the API still takes any whole hue from 0 to 359, or `ink`; fish made before keep their hues                                                                                                                          |

## Consequences

- Nine colours a part instead of 361: fish made by hand share hues more often. Revisit if visitors ask for finer shades, with a way to name them apart.
- A new colour band in `HUE_NAMES` is a new swatch at once; `src/tank/colours/colours.test.ts` checks each swatch falls in its own band.
- The range of [ADR 0022](0022-make-a-fish-in-the-page.md), its painted track and its "No colour" box are gone: ADR 0022 is superseded on its colours, and ADR 0014 on the maker's slider. ADR 0014's rule for a colour stands.
- The maker's top is taller: the room kept under the words for a pane at its least (`--maker-least` in `src/styles/tank/words.css`) grew to 21rem, so its buttons stay in the tank on a short screen.
- Left out of the mock-ups: a die that suggests a name, bubbles from the fish's mouth, letters that scramble as a part changes.

## Errata

- 2026-12-15, Decision, The top, Tabs and Colours, and Consequences: `src/tank/maker-stage.ts`, `src/tank/tabs.ts`, `src/tank/colours.ts`, `src/tank/colours.test.ts` → `src/tank/maker/maker-stage.ts`, `src/tank/maker/tabs.ts`, `src/tank/maker/colours.ts`, `src/tank/maker/colours.test.ts`, src/tank/ sorted into folders by job ([#118](https://github.com/Nexlein/Asciarium/pull/118))
- 2026-12-15, Consequences: `src/styles/tank.css` → `src/styles/tank/words.css`, tank.css split into src/styles/tank/ ([#119](https://github.com/Nexlein/Asciarium/pull/119))
- 2027-01-02, Decision and Consequences: `src/tank/maker/colours.ts`, `src/tank/maker/colours.test.ts` → `src/tank/colours/colours.ts`, `src/tank/colours/colours.test.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
