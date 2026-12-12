// The visit's mix of ASCII and pixel art (docs/adr/0032-ascii-and-pixel-art-mixed.md): drawn once a visit, the share
// of what may be drawn either way that comes in pixels, and how often a thing comes mixed, in characters and pixels at
// once. Each thing then draws its own style from the mix, each mixed thing its own share of pixels. Pure: no page.
import { between, seeded } from './chance.ts';
import type { Random } from './chance.ts';

/** How a thing is drawn: in characters, in pixels, or in characters with some of its parts in pixels. */
export type Style = 'ascii' | 'pixel' | 'mixed';

/** A visit's mix: the share of things drawn in pixels, and of things drawn mixed, from 0 to 1. */
export interface Mix {
    pixel: number;
    mixed: number;
}

/** What a visit draws its mix from: around even, some visits leaning one way, some the other. A mixed thing draws
 * the share of its parts in pixels from `parts`. */
const DRAWN = { pixel: [0.3, 0.7], mixed: [0.1, 0.35], parts: [0.3, 1] } as const;

/** No pixels and nothing mixed: the page's own drawing, as without JavaScript. */
export const ASCII_ONLY: Mix = { pixel: 0, mixed: 0 };

/** Sets the mix's sequence apart from any other drawn from the same seed. */
const SALT = 0x2f6b_9a1d;

/** The visit's mix, from its seed: the same seed, the same mix. */
export function mixOf(seed: number): Mix {
    const random = seeded(seed ^ SALT);
    return { pixel: between(random, ...DRAWN.pixel), mixed: between(random, ...DRAWN.mixed) };
}

/** A thing's style, among those it may take (ASCII always among them): mixed by the mix's share of mixed things, else
 * in pixels by its share of pixels. A thing with no pixel twin comes mixed by the share of pixels, its own pixel side.
 * Two draws whatever the styles, so a list of things draws the same way whichever styles each may take. */
export function styleOf(mix: Mix, random: Random, styles: readonly Style[]): Style {
    const mixed = random();
    const pixel = random();
    const canMix = styles.includes('mixed');
    const canPixel = styles.includes('pixel');
    if (canMix && mixed < (canPixel ? mix.mixed : mix.pixel)) return 'mixed';
    if (canPixel && pixel < mix.pixel) return 'pixel';
    return 'ascii';
}

/** A floor's styles: each thing's drawn with `random`, in characters once `most` things came otherwise; how many came
 * otherwise so far, and room given back by things drawn but never laid. */
export interface Styler {
    style: (styles: readonly Style[]) => Style;
    spent: () => number;
    refund: (count: number) => void;
}

export function styler(mix: Mix, random: Random, most: number): Styler {
    let drawn = 0;
    return {
        style(styles) {
            const style = styleOf(mix, random, styles);
            if (style === 'ascii' || drawn >= most) return 'ascii';
            drawn++;
            return style;
        },
        spent: () => drawn,
        refund(count) {
            drawn -= count;
        }
    };
}

/** Which of a thing's `count` parts come in pixels, by its style: all of them, none, or, mixed, a share it draws. */
export function partsOf(style: Style, random: Random, count: number): boolean[] {
    return style === 'mixed' ? pixelParts(random, count) : Array.from({ length: count }, () => style === 'pixel');
}

/** Which of a mixed thing's `count` parts come in pixels: each by a share the thing draws, one at least. */
export function pixelParts(random: Random, count: number): boolean[] {
    const share = between(random, ...DRAWN.parts);
    const parts = Array.from({ length: count }, () => random() < share);
    if (count > 0 && !parts.includes(true)) parts[Math.floor(random() * count)] = true;
    return parts;
}
