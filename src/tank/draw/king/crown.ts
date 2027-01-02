// The crown of the owner's fish (docs/adr/0068-the-owner-s-fish.md), drawn from rules and ranges as the decor is
// (docs/adr/0030-the-decor-is-generated-from-rules.md), never from a list of finished ones: in pixels, in characters,
// mixed, points in characters on a band in pixels (docs/adr/0032-ascii-and-pixel-art-mixed.md), or in low poly
// (faceted-crown.ts). Each side is the other's mirror, so one crown serves a fish facing either way. Pure: no page.
// glyph-element.ts puts it in the page (src/styles/tank/king.css), src/tank/picture/king-picture.ts on the downloaded
// picture.
import type { Solid } from '../../low-poly/solids.ts';
import type { Dye } from '../../pixel-art/dyes.ts';
import { colour } from '../../pixel-art/dyes.ts';
import { drawn } from '../../pixel-art/rows.ts';
import type { Pixels, Rows } from '../../pixel-art/rows.ts';
import { drawCount, drawOne, shuffled, within } from '../../world/chance.ts';
import type { Random, Range } from '../../world/chance.ts';
import { COLUMN, GLYPHS, glyph } from '../../world/glyphs.ts';
import { drawFacetedCrown } from './faceted-crown.ts';
import type { CrownColour } from './faceted-crown.ts';

/** A point of the crown, from the middle of its foot: across, and up, in em of the fish's line. */
interface Place {
    x: number;
    y: number;
}

/** A character of the crown: its middle across, its baseline up; in gold, or in the jewels' hue. */
interface Mark extends Place {
    character: string;
    jewel: boolean;
}

/** A light that glints on a tip of the crown: once every so many seconds, `since` of them gone as the page's clock
 * starts, so the first comes soon. */
interface Glint extends Place {
    every: number;
    since: number;
}

/** How many seconds of its turn this light has behind it, so many seconds into the page: a crown drawn again, as its
 * fish turns, goes on glinting where it was. */
export const elapsed = ({ every, since }: Pick<Glint, 'every' | 'since'>, seconds: number): number =>
    (since + seconds) % every;

/** What a style draws: its rows in pixels or its faces, standing on its foot, its characters, and its tips. */
interface Shape {
    rows?: Rows;
    solid?: Solid<CrownColour>;
    marks: readonly Mark[];
    tips: readonly Place[];
}

/** Where the middle of the crown's foot stands on the skull: from the left of the skull and down from the top of the
 * line, in em of it. */
export interface Foot {
    along: number;
    down: number;
}

export interface Crown {
    foot: Foot;
    /** How far it leans back on the skull, in degrees. */
    lean: number;
    /** Its gold's hue, its pixels' and its characters', and its jewels', in degrees. */
    gold: number;
    jewel: number;
    /** What stands on its foot in pixels: all of it, or its band; nothing where it is all in characters. */
    pixels: Pixels | undefined;
    /** All of it in low poly, or nothing: a unit of it is a pixel's side. */
    solid: Solid<CrownColour> | undefined;
    marks: readonly Mark[];
    glints: readonly Glint[];
}

/** A pixel's side; its characters' font size, and how far apart they stand; in em of the line. The stroke that thickens
 * its characters, in em of their own size. As in src/styles/tank/king.css. */
export const CROWN = { pixel: 0.096, font: 0.58, step: 0.34, stroke: 0.05 } as const;

const LEAN = [5, 14] as const;
/** The jewels' hues, past 360 round again: any but the gold's own. */
const JEWELS = [130, 400] as const;
const GLINT = { count: [2, 3], every: [4, 10] } as const;

/** In pixels: half its width, its middle column aside; how high its points rise, the middle one and the side ones,
 * neither higher than its half width, those between no higher than the lower of the two; its rows under them, over its
 * band; how far apart its jewels are. */
const SHAPE = { half: [3, 5], middle: [2, 4], side: [2, 4], body: [1, 2], apart: [2, 3] } as const;
/** How often it has a point between the middle and a side, where there is room; its tips capped, in light or, of those,
 * with a jewel; a light on each shoulder; in characters, a jewel between its sides. */
const CHANCE = { between: 0.6, capped: 0.8, jewelled: 0.3, shoulders: 0.5, held: 0.5 } as const;
/** How high its highest points are at least where two rows stand under them: under lower ones, it would be a block. */
const TALL = 4;
/** How deep a valley between two points is at least, in pixels: a crown, not a loaf. */
const VALLEY = 2;
/** How many pixels a point loses a column away from its tip, the widest first; the last, a spike, which leaves a
 * valley beside any point. */
const SLOPES = [1, 2, 9] as const;

/** Its gold's hues, from one near amber to one near lemon. */
const GOLD = [74, 92] as const;
/** The gold's tones in pixels: its body, its lights, its band's shade. */
const TONES: Dye['tones'] = {
    o: { l: 0.82, c: 0.18 },
    l: { l: 0.95, c: 0.09, turn: 8 },
    d: { l: 0.61, c: 0.13, turn: -12 }
};

/** A drawing as wide as this either side of its middle column, each side the other's mirror: each pixel's letter from
 * how far it is from the middle, and how high from the foot. */
function mirrored(half: number, high: number, at: (x: number, up: number) => string): Rows {
    return drawn(2 * half + 1, high, (column, y) => at(Math.abs(column - half), high - 1 - y));
}

/** How far from the middle its jewels are: one in the middle or none, then as far apart as drawn. */
function jewelColumns(random: Random, half: number): number[] {
    const apart = drawCount(random, SHAPE.apart);
    const first = random() < 0.5 ? 0 : Math.ceil(apart / 2);
    return [first, first + apart].filter((x) => x < half);
}

/** How high its points rise at each column, from the middle one to a side: the widest points that leave each valley
 * between two of these peaks deep enough. */
function outline(peaks: readonly { x: number; high: number }[], half: number): number[] {
    const heights = SLOPES.map((slope) =>
        Array.from({ length: half + 1 }, (_, x) =>
            Math.max(0, ...peaks.map((peak) => peak.high - slope * Math.abs(x - peak.x)))
        )
    );
    return heights.find((rises) =>
        peaks.slice(1).every((peak, before) => {
            const from = peaks[before]!;
            return Math.min(...rises.slice(from.x, peak.x)) <= Math.min(from.high, peak.high) - VALLEY;
        })
    )!;
}

/** The whole crown in pixels. */
function inPixels(random: Random): Shape {
    const half = drawCount(random, SHAPE.half);
    const rise = ([least, most]: Range) => drawCount(random, [least, Math.min(most, half)]);
    const middle = rise(SHAPE.middle);
    const side = rise(SHAPE.side);
    const between = half > SHAPE.half[0] && random() < CHANCE.between;
    const peaks = [
        { x: 0, high: middle },
        ...(between
            ? [{ x: drawOne(random, [Math.floor(half / 2), Math.ceil(half / 2)]), high: Math.min(middle, side) }]
            : []),
        { x: half, high: side }
    ];
    const heights = outline(peaks, half);
    const body = Math.max(middle, side) < TALL ? 1 : drawCount(random, SHAPE.body);
    const shoulders = random() < CHANCE.shoulders;
    const jewels = jewelColumns(random, half);
    const cap = random() < CHANCE.capped ? (random() < CHANCE.jewelled ? 'r' : 'l') : 'o';
    const rows = mirrored(half, Math.max(middle, side) + body + 1, (x, up) => {
        const top = body + heights[x]!;
        if (up === 0) return 'd';
        if (up > top) return '.';
        if (up === top && peaks.some((peak) => peak.x === x)) return cap;
        if (up === 1 && jewels.includes(x)) return 'r';
        return shoulders && up === body && x === half - 1 ? 'l' : 'o';
    });
    const tips = peaks.flatMap(({ x, high }) =>
        (x ? [-x, x] : [0]).map((column) => ({ x: column * CROWN.pixel, y: (body + high + 0.5) * CROWN.pixel }))
    );
    return { rows, marks: [], tips };
}

/** Where the mono font's characters end, in em of their own size, from their baseline: strokes run under it, letters
 * stand on it, a band's line lies over it; a stroke's top is over a letter's. */
const FONT = { stroke: -0.14, line: 0.265, cap: 0.7, tall: 0.77 } as const;

/** Its three points in characters, standing `foot` em over its foot, and their tips. */
function pointsInCharacters(random: Random, foot: number): Pick<Shape, 'marks' | 'tips'> {
    const [left, right] = Array.from(drawOne(random, GLYPHS.crownSides)) as [string, string];
    // A plain stroke stands between two that lean, never between letters, which it would turn into a word
    const middle = glyph(
        random,
        random() < CHANCE.held ? GLYPHS.crownJewel : GLYPHS.crownPoint + (left === '\\' ? '|' : '')
    );
    const marks = [left, middle, right].map((character, at) => ({
        character,
        x: (at - 1) * CROWN.step,
        y: foot - (/\w/.test(character) ? 0 : FONT.stroke) * CROWN.font,
        jewel: GLYPHS.crownJewel.includes(character)
    }));
    // A side point leans out: its tip is a little further from the middle
    const tips = marks.map(({ x, y }) => ({ x: x + Math.sign(x) * 0.08, y: y + FONT.cap * CROWN.font }));
    return { marks, tips };
}

/** The whole crown in characters: its points, over a band of one character. */
function inCharacters(random: Random): Shape {
    const character = glyph(random, GLYPHS.crownBand);
    const { marks, tips } = pointsInCharacters(random, 0.09);
    const band = marks.map(({ x }) => ({ character, x, y: -FONT.line * CROWN.font, jewel: false }));
    return { marks: [...band, ...marks], tips };
}

/** The whole crown in low poly. */
function inFacets(random: Random): Shape {
    const { solid, tips } = drawFacetedCrown(random);
    return { solid, marks: [], tips: tips.map(({ x, y }) => ({ x: x * CROWN.pixel, y: y * CROWN.pixel })) };
}

/** Points in characters over a band in pixels, as wide as they are, jewels in its gold. */
function inBoth(random: Random): Shape {
    const half = Math.round((1.5 * CROWN.step) / CROWN.pixel - 0.5);
    const jewels = jewelColumns(random, half);
    const rows = mirrored(half, 2, (x, up) => (up === 0 ? 'd' : jewels.includes(x) ? 'r' : 'o'));
    return { rows, ...pointsInCharacters(random, (rows.length + 0.1) * CROWN.pixel) };
}

/** Each style, as likely. */
const STYLES = [inPixels, inCharacters, inBoth, inFacets] as const;

/** How many columns wide its drawing is and how many rows high, in pixels or in facets: none for one in characters. */
export const sizeOf = ({ pixels, solid }: Pick<Crown, 'pixels' | 'solid'>): { wide: number; high: number } =>
    solid ?? { wide: pixels?.rows[0]!.length ?? 0, high: pixels?.rows.length ?? 0 };

/** How far its top is over the middle of the line, in em of it: leaning back, it lifts its front corners. */
export function riseOf(crown: Crown): number {
    const { wide, high } = sizeOf(crown);
    const lean = (crown.lean * Math.PI) / 180;
    const corners = [
        { x: (wide / 2) * CROWN.pixel, y: high * CROWN.pixel },
        ...crown.marks.map(({ x, y }) => ({ x: x + (COLUMN / 2) * CROWN.font, y: y + FONT.tall * CROWN.font }))
    ];
    return 0.5 - crown.foot.down + Math.max(...corners.map(({ x, y }) => x * Math.sin(lean) + y * Math.cos(lean)));
}

/** A crown that stands on `foot`, from these numbers: the same ones, the same crown. */
export function drawCrown(random: Random, foot: Foot): Crown {
    const { rows, solid, marks, tips } = drawOne(random, STYLES)(random);
    const gold = within(random, GOLD);
    const jewel = drawCount(random, JEWELS) % 360;
    const palette = colour(
        { dyes: [{ hues: [[gold, gold]], tones: TONES }], fixed: { r: `oklch(0.64 0.21 ${jewel})` } },
        random
    );
    const glints = shuffled(tips, random)
        .slice(0, drawCount(random, GLINT.count))
        .map(({ x, y }) => {
            const every = within(random, GLINT.every);
            return { x, y, every, since: random() * every };
        });
    const pixels = rows && { rows, palette };
    return { foot, lean: drawCount(random, LEAN), gold, jewel, pixels, solid, marks, glints };
}
