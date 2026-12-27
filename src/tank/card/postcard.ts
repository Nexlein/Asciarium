// A fish's picture to download (docs/design.md, "Downloading a fish"; docs/adr/0037-download-a-fish-as-a-picture.md):
// the size of a share picture, the fish big in the middle on the tank's water, its name and number under it, the day
// it came, and the site's address in a corner; bubbles rise either side, drawn from ranges, so no two pictures are
// the same. Pure: no page. download.ts paints it; the picture of a fish's link takes its bubbles, its tag and its glow
// (server/picture/draw.ts).
import { foldName } from '../../../shared/name.ts';
import { OG_SIZE } from '../../core/share-image.ts';
import { drawCount, drawOne, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { GLYPHS } from '../world/glyphs.ts';
import { MOTIF_STYLES, styleOf } from '../world/mix.ts';
import type { Mix, MotifStyle } from '../world/mix.ts';

/** The picture, in CSS pixels, drawn at `scale` device pixels each: a share picture's 1200x630, sharp on a phone. */
export const POSTCARD = { ...OG_SIZE, scale: 2 } as const;

/** How far a character's baseline lies under the middle of its box, in em: the mono font holds 1.025 em over it and
 * 0.275 em under it. Known, not measured: the box's measures on a canvas (`fontBoundingBoxAscent`) come after the
 * oldest Firefox the site runs in (docs/architecture.md). */
export const MONO_BASELINE = 0.375;

/** Where the words sit, from the top, in CSS pixels, and their sizes: the fish's middle, then the baselines. */
export const LAYOUT = {
    fish: { middle: 258, size: 140 },
    name: { baseline: 432, size: 48 },
    since: { baseline: 482, size: 24 },
    site: { inset: 28, size: 20 }
} as const;

/** The owner's tag beside the name (docs/adr/0068-the-owner-s-fish.md): how far it stands from the number, its text's
 * size and its padding on each side, its height, and how far its middle sits above the baseline. */
export const TAG = { gap: 20, size: 24, padding: 14, height: 38, up: 16 } as const;

/** How much of the ink a bubble takes, as on the tank (.bubble in src/styles/tank/creatures.css), and how much of its
 * body's colour a fish's glow takes, in percent. */
export const [BUBBLE_INK, FISH_GLOW] = [60, 35] as const;

/** The bubbles: a band each side, clear of the fish (9 characters at most, the owner's, 0.6 em each: 756 px wide) and
 * of the words under it; a few trails in each, each trail its bubbles one over the other, swaying, growing as they
 * rise, as in water. */
const BUBBLES = {
    bands: [
        [70, 190],
        [1010, 1130]
    ],
    trails: [1, 2],
    count: [3, 6],
    start: [440, 540],
    rise: [42, 74],
    sway: [-14, 14],
    size: [14, 20],
    growth: [1.06, 1.18],
    /** A trail grows through the round characters (glyphs.ts) from one of `first` up to `last`: past it, a bubble this
     * big would read as a letter. */
    glyphs: { first: ['°', 'º'], last: 'o' }
} as const;

const ROUND = Array.from(GLYPHS.round);

export interface Bubble {
    /** Its middle, from the left. */
    x: number;
    /** Its baseline, from the top. */
    y: number;
    size: number;
    style: MotifStyle;
    glyph: string;
}

/** Bubbles for one picture, drawn with `random`: in trails either side of the fish, inside the picture, each in a style
 * of this mix. */
export function bubbles(random: Random, mix: Mix): Bubble[] {
    return BUBBLES.bands.flatMap((band) =>
        Array.from({ length: drawCount(random, BUBBLES.trails) }, () => {
            const x = within(random, band);
            let y = within(random, BUBBLES.start);
            let size = within(random, BUBBLES.size);
            const first = ROUND.indexOf(drawOne(random, BUBBLES.glyphs.first));
            const last = ROUND.indexOf(BUBBLES.glyphs.last);
            return Array.from({ length: drawCount(random, BUBBLES.count) }, (_, step) => {
                const glyph = ROUND[Math.min(first + step, last)] ?? BUBBLES.glyphs.last;
                const style = styleOf(mix, random, MOTIF_STYLES);
                const bubble = { x: x + within(random, BUBBLES.sway), y, size, style, glyph };
                y -= within(random, BUBBLES.rise);
                size *= within(random, BUBBLES.growth);
                return bubble;
            });
        }).flat()
    );
}

/** The file's name: "asciarium-nemo-12.png", the name folded to ASCII as the word check reads it, a hyphen for any
 * run of other characters. */
export function fileName(name: string, number: number): string {
    const folded = foldName(name)
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    return `asciarium-${folded || 'fish'}-${number}.png`;
}
