// The colours a fish's parts take in words and in the maker (docs/adr/0034-make-a-fish-on-the-fish.md): eight named
// bands of the oklch hue circle, and a swatch in the middle of each, which the maker offers. Pure: no page.
import { HUE_MAX } from '../../../shared/fish.ts';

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

/** The hues the maker offers, a swatch per colour in the order of the names: each in the middle of its colour's band,
 * pink's across 0. As many as the names, so never none. */
export const SWATCHES = HUE_NAMES.map(([start], at) => {
    const end = HUE_NAMES[at + 1]?.[0] ?? HUE_NAMES[0][0] + HUE_MAX + 1;
    return Math.round((start + end) / 2) % (HUE_MAX + 1);
}) as readonly number[] as readonly [number, ...number[]];
