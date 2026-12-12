# ADR 0014: A free hue for each part of a fish

- Status: Superseded by [ADR 0025](0025-each-hue-as-vivid-as-srgb-holds-it.md), partly: the chroma; and by [ADR 0034](0034-make-a-fish-on-the-fish.md), partly: the maker's slider
- Date: 2026-12-05
- Links: [#6](https://github.com/Nexlein/Asciarium/pull/6)

## Context

The first draft gave each fish one of six named colours. The owner wanted more freedom: any colour, and a fish with a different colour on each part. Two themes draw the same fish: Midnight on near-black, Daylight on near-white ([ADR 0010](0010-accessibility-and-motion.md) asks for WCAG AA text contrast in both).

| Option                              | Verdict                                                                                        |
| ----------------------------------- | ---------------------------------------------------------------------------------------------- |
| Six named colours, one per fish     | safe, but little choice                                                                        |
| Any colour (hue, lightness, chroma) | no: a dark blue vanishes on Midnight, a pale yellow on Daylight; no single value reads in both |
| One free hue per fish               | reads in both themes, one colour only                                                          |
| A free hue per part                 | chosen: reads in both themes, and a fish can be multicoloured                                  |

## Decision

| Point    | Rule                                                                                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Parts    | the tail, the body and the eye each take a colour; the mouth follows the body                                                                                                   |
| A colour | a hue in whole degrees, 0 to 359, or `ink`, the theme's text colour; the server refuses anything else (`readParts`)                                                             |
| Drawn as | `oklch(L C hue)`: each theme sets one lightness `L` and one chroma `C` (`--fish-l`, `--fish-c` in `src/styles/tokens.css`)                                                      |
| Readable | every hue at a theme's `L` and `C` stays in sRGB and reads at AA on the page, a card and a raised card (`--bg`, `--surface`, `--raised`): `tests/tokens.test.ts` checks all 360 |
| Signal   | `--signal` marks activity around a fish (your own, the newest), never as its colour                                                                                             |

## Consequences

- Any hue, not any colour: no black, white or pastel by choice. Daylight's chroma is lower than Midnight's: dark colours in sRGB hold less of it.
- The API stores numbers, not CSS: a theme can change `L` and `C` later, and every fish follows.
- A new theme must pass the same test over 360 hues before it ships.
- The fish maker ([ADR 0022](0022-make-a-fish-in-the-page.md)) gives each part a hue slider, or no colour: the theme's ink; colour alone never tells fish apart: name and number do ([ADR 0010](0010-accessibility-and-motion.md)).

## Errata

- 2026-12-08, Consequences, the fish maker: "(step 3) needs a hue picker per part" → "([ADR 0022](0022-make-a-fish-in-the-page.md)) gives each part a hue slider, or no colour: the theme's ink": step 3 made it
