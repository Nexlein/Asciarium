// The visit's mix of ASCII, pixel art and low poly (docs/adr/0032-ascii-and-pixel-art-mixed.md,
// docs/adr/0076-low-poly-on-the-seabed.md): drawn once a visit, how readily what may be drawn in several styles comes
// in each, and how often a thing comes mixed, in characters and pixels at once. Each thing then draws its own style
// from the mix, among those it may take, each mixed thing its own share of pixels. Pure: no page.
import { drawUpTo, drawWeighted, seeded, within } from './chance.ts';
import type { Random } from './chance.ts';

/** How a thing is drawn: in characters, in pixels, in facets (low poly), or in characters with some of its parts in
 * pixels. */
export type Style = 'ascii' | 'pixel' | 'facets' | 'mixed';

/** What a thing comes in when it is drawn whole in one style, wherever that is: a bubble or a crumb of food in the
 * tank, the page's arrival or a fish's picture, a piece of the sky, the sea, the surface and what falls on it, a rock
 * or a plant of the seabed. */
export const MOTIF_STYLES = ['ascii', 'pixel', 'facets'] as const satisfies readonly Style[];
export type MotifStyle = (typeof MOTIF_STYLES)[number];
/** What a thing comes in when some of its parts may be in pixels, the others in characters. */
export const MIXED_STYLES = [...MOTIF_STYLES, 'mixed'] as const satisfies readonly Style[];

/** A visit's mix: how readily a thing comes in characters, in pixels and in facets, each beside the others; and the
 * share of things drawn mixed, from 0 to 1. */
export type Mix = Record<Style, number>;

/** What a visit draws its mix from: some visits about even, some leaning far one way or another. A mixed thing draws
 * the share of its parts in pixels from `parts`. */
const DRAWN = { lean: [0.2, 1.8], mixed: [0.1, 0.35], parts: [0.3, 1] } as const;

/** Characters wherever a thing has them, and nothing mixed: for the picture of a fish's link (server/picture/draw.ts),
 * and the tests that look at them alone. */
export const ASCII_ONLY: Mix = { ascii: 1, pixel: 0, facets: 0, mixed: 0 };

/** Sets the mix's sequence apart from any other drawn from the same seed. */
const SALT = 0x2f6b_9a1d;

/** The visit's mix, from its seed: the same seed, the same mix. */
export function mixOf(seed: number): Mix {
    const random = seeded(seed ^ SALT);
    const lean = () => within(random, DRAWN.lean);
    return { ascii: lean(), pixel: lean(), facets: lean(), mixed: within(random, DRAWN.mixed) };
}

/** A thing's style, among those it may take: mixed by the mix's share of mixed things, else one of the others as
 * readily as the mix has it. Two draws whatever the styles, so a list of things draws the same way whichever styles
 * each may take. */
export function styleOf<S extends Style>(mix: Mix, random: Random, styles: readonly S[]): S {
    const isMixed = random() < mix.mixed;
    const mixed = styles.find((style) => style === 'mixed');
    const { style } = drawWeighted(
        random,
        styles.map((each) => ({ style: each, weight: each === 'mixed' ? 0 : mix[each] }))
    );
    return mixed && isMixed ? mixed : style;
}

/** A floor's styles: each thing's drawn with `random`, in characters, if it has any, once `most` of those that do came
 * otherwise; how many came otherwise so far, and room given back by things drawn but never laid. */
export interface Styler {
    style: <S extends Style>(styles: readonly S[]) => S;
    spent: () => number;
    refund: (count: number) => void;
}

export function styler(mix: Mix, random: Random, most: number): Styler {
    let drawn = 0;
    return {
        style(styles) {
            const style = styleOf(mix, random, styles);
            const ascii = styles.find((each) => each === 'ascii');
            if (!ascii || style === ascii) return style;
            if (drawn >= most) return ascii;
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
    const share = within(random, DRAWN.parts);
    const parts = Array.from({ length: count }, () => random() < share);
    if (count > 0 && !parts.includes(true)) parts[drawUpTo(random, count - 1)] = true;
    return parts;
}
