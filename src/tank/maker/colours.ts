// The colours a fish's parts take in words and in the maker (docs/adr/0034-make-a-fish-on-the-fish.md): eight named
// bands of the oklch hue circle, a swatch in the middle of each, which the maker offers, and a colour drawn from them
// at random. Pure: no page.
import { HUE_MAX } from '../../../shared/fish.ts';
import type { FishParts } from '../../../shared/fish.ts';
import { drawOne, drawUpTo, mapAll } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';

// Where each colour's name starts on the oklch hue circle, in degrees: the hues of plain red, orange, yellow, green,
// cyan, blue and purple fall inside their own (tests). Pink runs over 0 up to red
const HUE_NAMES = [
    [10, 'red'],
    [45, 'orange'],
    [80, 'yellow'],
    [120, 'green'],
    [170, 'cyan'],
    [220, 'blue'],
    [285, 'purple'],
    [335, 'pink']
] as const;

/** A colour's name, as the dictionaries key it (maker.colours in src/i18n/en.ts). */
export type ColourName = (typeof HUE_NAMES)[number][1];

/** The name of a hue's colour: "red". */
export function colourOf(hue: number): ColourName {
    return HUE_NAMES.findLast(([start]) => hue >= start)?.[1] ?? 'pink';
}

/** Each colour's band, in the order of the names: its first hue and the next band's, in whole degrees; pink's runs
 * past HUE_MAX, across 0. */
const BANDS = mapAll(
    HUE_NAMES,
    ([start], at) => [start, HUE_NAMES[at + 1]?.[0] ?? HUE_NAMES[0][0] + HUE_MAX + 1] as const
);

/** The hues the maker offers, a swatch per colour in the order of the names: each in the middle of its colour's band,
 * pink's across 0. As many as the names, so never none. */
export const SWATCHES: readonly [number, ...number[]] = mapAll(
    BANDS,
    ([start, end]) => Math.round((start + end) / 2) % (HUE_MAX + 1)
);

/** How often a colour drawn at random is the theme's ink, from 0 to 1. */
const INK_SHARE = 0.1;

/** A part's colour drawn at random: the theme's ink now and then, else a colour's band, each as likely, then any hue
 * of it, each as likely. */
export function drawColour(random: Random): FishParts['colours']['body'] {
    if (random() < INK_SHARE) return 'ink';
    const [start, end] = drawOne(random, BANDS);
    return (start + drawUpTo(random, end - 1 - start)) % (HUE_MAX + 1);
}
