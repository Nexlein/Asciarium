// A fish's picture to download (docs/design/card-and-list.md, "Downloading a fish"; docs/adr/0037-download-a-fish-as-a-picture.md):
// the size of a share picture, the fish big in the middle on the tank's water, its name and number under it, the day
// it came, and the site's address in a corner; bubbles rise either side, drawn from ranges, so no two pictures are
// the same. Pure: no page. picture.ts paints it; the picture of a fish's link takes its bubbles, its tag and its glow
// (server/picture/draw.ts).
import { foldName } from '../../../shared/name.ts';
import { OG_SIZE } from '../../core/share-image.ts';
import { riseOf } from '../draw/king/crown.ts';
import { crownOn } from '../draw/king/king.ts';
import { bonesOf, drawFacing, lineOf, widthOf } from '../draw/fish/line.ts';
import type { Facing, Look } from '../draw/fish/line.ts';
import { PIXEL } from '../pixel-art/rows.ts';
import { drawCount, drawOne, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { COLUMN, GLYPHS } from '../world/glyphs.ts';
import { MOTIF_STYLES, styleOf } from '../world/mix.ts';
import type { Mix, MotifStyle } from '../world/mix.ts';
import type { Screen } from '../world/screen-kind.ts';
import type { Box } from '../world/sim.ts';

/** What a fish is taken away as, in a file: its picture, or its sticker (sticker.ts). */
export type Format = 'picture' | 'sticker';

/** The picture, in CSS pixels, drawn at `scale` device pixels each: a share picture's 1200x630, sharp on a phone. */
export const POSTCARD = { ...OG_SIZE, scale: 2 } as const;

/** Where the words sit, from the top, in CSS pixels, and their sizes: the fish's middle, then the baselines. */
export const LAYOUT = {
    fish: { middle: 195 },
    name: { baseline: 348, size: 48 },
    since: { baseline: 396, size: 24 },
    site: { inset: 28, size: 20 }
} as const;

/** The owner's tag beside the name (docs/adr/0068-the-owner-s-fish.md): how far it stands from the number, its text's
 * size and its padding on each side, its height, and how far its middle sits above the baseline. */
export const TAG = { gap: 20, size: 24, padding: 14, height: 38, up: 16 } as const;

/** How much of the ink a bubble takes, as on the tank (.bubble in src/styles/tank/creatures.css), and how much of its
 * body's colour a fish's glow takes, in percent. */
export const [BUBBLE_INK, FISH_GLOW] = [60, 35] as const;

/** What a picture says under its fish. */
export interface Words {
    name: string;
    number: string;
    tag: string;
    since: string;
    site: string;
}

/** How a fish lies in a picture: which way it faces, its middle, its characters' size, in CSS pixels, and its lean, in
 * degrees. */
export interface Pose {
    facing: Facing;
    x: number;
    y: number;
    size: number;
    lean: number;
}

/** The air kept over a fish and either side of it and its words, in CSS pixels. */
export const AIR = 16;

/** What a pose is drawn from: how large, how far off its place, across and down, how far it leans. Its line no longer
 * than `longest`, between the bubbles (BUBBLES); and how far over and under its middle it reaches, in em, the owner's
 * over as high as his crown and under as low as his longest bones. */
const POSE = {
    size: [126, 154],
    stray: [-7, 7],
    lean: [-4, 4],
    longest: 756,
    reach: { plain: 0.6, bones: 0.86 }
} as const;

/** A pose for this fish, whole and clear of the picture's top, over its name. */
export function drawPose(random: Random, fish: Look): Pose {
    const crown = crownOn(bonesOf(lineOf(fish, 'right')));
    const { plain, bones } = POSE.reach;
    const y = LAYOUT.fish.middle + within(random, POSE.stray);
    const lean = within(random, POSE.lean);
    const half = widthOf(fish) / 2;
    const tilt = half * Math.sin((Math.abs(lean) * Math.PI) / 180);
    const under = LAYOUT.name.baseline - 0.75 * LAYOUT.name.size - y;
    return {
        facing: drawFacing(random),
        x: POSTCARD.width / 2 + within(random, POSE.stray),
        y,
        size: Math.min(
            within(random, POSE.size),
            POSE.longest / (2 * half),
            (y - AIR) / ((crown ? riseOf(crown) : plain) + tilt),
            under / ((crown ? bones : plain) + tilt)
        ),
        lean
    };
}

/** The place of a fish so many pixels long and of its words, which nothing tall on the floor reaches, in CSS pixels: as
 * wide as the widest of the three rows and its air, the owner's tag in its row narrower than the fish, and down to
 * under the last. */
export function clearOf(fish: number, { name, number, since }: Pick<Words, 'name' | 'number' | 'since'>): Box {
    const words = Math.max(`${name} ${number}`.length * LAYOUT.name.size, since.length * LAYOUT.since.size);
    const width = Math.max(fish, words * COLUMN) + 2 * AIR;
    return {
        left: (POSTCARD.width - width) / 2,
        top: 0,
        width,
        height: LAYOUT.since.baseline + LAYOUT.since.size / 2
    };
}

/** What the decor of a picture is drawn from. The floor: how many of the picture's pixels one of a drawing takes, a
 * whole number, so that none is blurred; where its foot lies, from the top, the sand going on under it; as a phone's
 * floor or a wide screen's. The rays: how many, all leaning one way by about `slant` degrees, each `stray` off it, one
 * in each part of the width, so wide and so long, in CSS pixels, and how bright; all as `soft` on each side, a share of
 * their width. */
const SCENERY = {
    grain: [5, 7],
    foot: [590, 614],
    rays: {
        count: [3, 5],
        slant: [8, 20],
        stray: [-4, 4],
        wide: [170, 340],
        long: [420, 720],
        light: [0.35, 0.9],
        soft: [0.3, 0.49]
    }
} as const;

/** A ray of light: where it leaves the surface, which way it leans, its size and how bright it is. */
interface Ray {
    x: number;
    slant: number;
    wide: number;
    long: number;
    light: number;
}

/** What the decor of a picture is drawn with, each picture's its own: how large the floor is drawn, where its foot
 * lies, for which screen, the rays and how much of their width is soft on each side. */
export interface Scenery {
    zoom: number;
    foot: number;
    screen: Screen;
    rays: Ray[];
    soft: number;
}

export function drawScenery(random: Random): Scenery {
    const { grain, foot, rays } = SCENERY;
    const count = drawCount(random, rays.count);
    const slant = within(random, rays.slant) * (random() < 0.5 ? -1 : 1);
    return {
        zoom: drawCount(random, grain) / (PIXEL * POSTCARD.scale),
        foot: within(random, foot),
        screen: drawOne(random, ['phone', 'wide'] as const),
        soft: within(random, rays.soft),
        rays: Array.from({ length: count }, (_, i): Ray => ({
            x: ((i + random()) / count) * POSTCARD.width,
            slant: slant + within(random, rays.stray),
            wide: within(random, rays.wide),
            long: within(random, rays.long),
            light: within(random, rays.light)
        }))
    };
}

/** How far from its left a floor so `wide`, its columns this many pixels each, may be shown in a picture, in pixels:
 * each column at which nothing that stands on it reaches the words' place. */
export function shownFrom(
    { wide, cell }: { wide: number; cell: number },
    things: readonly Box[],
    clear: Box,
    picture: number
): number[] {
    const tall = things.filter(({ top }) => top < clear.top + clear.height);
    const columns = Math.floor((wide - picture) / cell) + 1;
    return Array.from({ length: columns }, (_, column) => column * cell).filter((from) =>
        tall.every(({ left, width }) => left + width < from + clear.left || left > from + clear.left + clear.width)
    );
}

/** The bubbles: a band each side, clear of the fish (`longest` in POSE) and of the words under it; a few trails in
 * each, each trail its bubbles one over the other, swaying, growing as they rise, as in water. */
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

/** The file's name: "asciarium-nemo-12.png", "asciarium-nemo-12-sticker.png": the name folded to ASCII as the word
 * check reads it, a hyphen for any run of other characters. */
export function fileName(name: string, number: number, format: Format): string {
    const folded = foldName(name)
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    return `asciarium-${folded || 'fish'}-${number}${format === 'sticker' ? '-sticker' : ''}.png`;
}
