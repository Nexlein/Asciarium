# ADR 0025: Each hue as vivid as sRGB holds it

- Status: Superseded by [ADR 0034](0034-make-a-fish-on-the-fish.md), partly: the maker's hue track
- Date: 2026-12-09
- Links: [ADR 0014](0014-a-free-hue-per-part.md)

## Context

[ADR 0014](0014-a-free-hue-per-part.md) draws every hue at one lightness and one chroma per theme. That chroma has to fit the hue that holds the least: in sRGB, at Midnight's lightness, a cyan (hue 195) stops at 0.126, a pink (hue 330) at 0.26. So every fish took the cyan's chroma, and the reds, pinks and violets looked dull, Daylight's most of all (0.08 for every hue, where hue 270 holds 0.29). The owner asked for fish that look better (visual notes, point 4).

Lightness, not chroma, sets the contrast: at one OKLCH lightness, the WCAG ratio barely moves as the chroma grows.

| Option                                      | Verdict                                                                                                                                                                                             |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One chroma per theme (ADR 0014)             | safe, but every hue as dull as the dullest                                                                                                                                                          |
| A higher chroma, the browser bringing it in | no: browsers clip each channel, which moves the hue and the lightness, and so the contrast                                                                                                          |
| A chroma per hue, worked out in CSS         | no: CSS cannot find where a hue leaves sRGB                                                                                                                                                         |
| A chroma per hue, computed by the page      | chosen: exact for each hue and theme, and checked like the rest                                                                                                                                     |
| Further on a wide-gamut screen (Display P3) | no: Firefox matches `color-gamut: p3` yet draws in sRGB, clipping each channel ([bug 1626624](https://bugzilla.mozilla.org/show_bug.cgi?id=1626624)); some Daylight greens fall to 4.34:1 on a card |

## Decision

| Point    | Rule                                                                                                                                                                                                                           |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Drawn as | `oklch(L C hue)`: `L` is the theme's `--fish-l`; `C` is as much as sRGB holds that hue at `L`, up to the theme's `--fish-vivid`, so no hue turns neon (`src/tank/colours/chroma.ts`)                                           |
| Computed | in the page, once the stylesheet applies, for the theme, into a style sheet of its own (`src/tank/colours/hues.ts`): one rule per hue for what carries its `data-hue`, and the maker's hue track; again when the theme changes |
| Readable | every hue, at its chroma, reads at AA on the page, a card, a raised card and a card's glass over the water: `tests/tokens.test.ts` checks all 360 in both themes                                                               |
| Decor    | the anemones keep one chroma per theme, `--fish-c`, which any hue takes: quieter than the fish                                                                                                                                 |

## Consequences

- Reds, pinks, violets and greens are much brighter, Daylight's above all; the cyans stay where they were: sRGB holds no more.
- A fish's colours now need the page's script, like the fish themselves: without it, there are no fish to colour.
- A new theme sets `--fish-vivid` too, and passes the same test over 360 hues.
- Revisit Display P3 once Firefox draws it: the test would then check the P3 chroma as well.

## Errata

- 2026-12-15, Decision, Drawn as and Computed: `src/tank/chroma.ts`, `src/tank/hues.ts` → `src/tank/draw/chroma.ts`, `src/tank/draw/hues.ts`, src/tank/ sorted into folders by job ([#118](https://github.com/Nexlein/Asciarium/pull/118))
- 2027-01-02, Decision: `src/tank/draw/chroma.ts`, `src/tank/draw/hues.ts` → `src/tank/colours/chroma.ts`, `src/tank/colours/hues.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
