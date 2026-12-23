// The crown of the owner's fish (docs/adr/0068-the-owner-s-fish.md), drawn from rules and ranges as the decor is
// (docs/adr/0030-the-decor-is-generated-from-rules.md), never from a list of finished ones: in pixels, in characters,
// or mixed, points in characters on a band in pixels (docs/adr/0032-ascii-and-pixel-art-mixed.md). Each side is the
// other's mirror, so one crown serves a fish facing either way. Pure: no page. glyph-element.ts puts it in the page
// (src/styles/tank/king.css), src/tank/card/king-picture.ts on the downloaded picture.
import type { Pixels, Rows } from '../pixel-art/rows.ts';
import { clear } from '../pixel-art/rows.ts';
import { colour } from '../seabed/pixels.ts';
import type { Dye } from '../seabed/pixels.ts';
import { drawCount, drawOne, shuffled, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { GLYPHS, glyph } from '../world/glyphs.ts';
import type { Style } from '../world/mix.ts';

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

/** A light that glints on a tip of the crown: once every so many seconds, the first time after so many. */
interface Glint extends Place {
    every: number;
    after: number;
}

export interface Crown {
    style: Style;
    /** How far it leans back on the skull, in degrees. */
    lean: number;
    /** Its jewels' hue, in degrees. */
    jewel: number;
    /** What stands on its foot in pixels: all of it, or its band; nothing where it is all in characters. */
    pixels: Pixels | undefined;
    marks: readonly Mark[];
    glints: readonly Glint[];
}

/** Where the middle of the crown's foot sits: from the left of the skull's character and down from its top, a little
 * back so the eye stays clear; a pixel's side; its characters' font size, how far apart they stand, and the stroke that
 * thickens them, in em of their own; the rest in em of the line. As in src/styles/tank/king.css. */
export const CROWN = { along: 0.69, down: 0.07, pixel: 0.096, font: 0.58, step: 0.34, stroke: 0.05 } as const;

const STYLES = ['pixel', 'ascii', 'mixed'] as const satisfies readonly Style[];
const LEAN = [5, 14] as const;
/** The jewels' hues: any but the gold's own. */
const JEWELS = [130, 400] as const;
const GLINT = { count: [2, 3], every: [4, 10] } as const;

/** In pixels: half its width, its middle column aside; how high its points rise, the middle one, the side ones and
 * those between them, at most as high, none higher than its half width; its rows under them, over its band, two only
 * where it is wide and tall enough not to be a block (BLOCK); how far apart its jewels are. */
const SHAPE = { half: [3, 5], middle: [2, 4], side: [2, 4], body: [1, 2], apart: [2, 3] } as const;
/** How often it has a point between the middle and a side, where there is room; its tips capped, in light or, of those,
 * with a jewel; a light on each shoulder; in characters, a jewel between its sides. */
const CHANCE = { between: 0.6, capped: 0.8, jewelled: 0.3, shoulders: 0.5, held: 0.5 } as const;
/** The half width, and the height of its points, a crown is at least to have two rows under them. */
const BLOCK = 4;
/** How deep a valley between two points is at least, in pixels: a crown, not a loaf. */
const VALLEY = 2;
/** How many pixels a point loses a column away from its tip, the widest first; the last, a spike. */
const SLOPES = [1, 2, 9] as const;

/** Its gold, a hue drawn for each: its body, its lights, its band's shade. */
const GOLD: Dye = {
    hues: [[74, 92]],
    tones: { o: { l: 0.82, c: 0.18 }, l: { l: 0.95, c: 0.09, turn: 8 }, d: { l: 0.61, c: 0.13, turn: -12 } }
};

/** The columns of its jewels, from the middle one: one in the middle or none, then as far apart as drawn. */
function jewelColumns(random: Random, half: number): number[] {
    const apart = drawCount(random, SHAPE.apart);
    const first = random() < 0.5 ? 0 : Math.ceil(apart / 2);
    return [first, first + apart].filter((x) => x < half);
}

/** Writes a letter in a row at this column and its mirror. */
function both(row: string[], half: number, x: number, letter: string): void {
    row[half - x] = letter;
    row[half + x] = letter;
}

/** How high its points rise at each column, from the middle one to a side, as sharp as leaves each valley deep
 * enough. */
function outline(peaks: readonly { x: number; high: number }[], half: number): number[] {
    const at = (slope: number) =>
        Array.from({ length: half + 1 }, (_, x) =>
            Math.max(0, ...peaks.map((point) => point.high - slope * Math.abs(x - point.x)))
        );
    const deep = (heights: readonly number[]) =>
        peaks.slice(1).every((point, before) => {
            const from = peaks[before]!;
            return Math.min(...heights.slice(from.x, point.x)) <= Math.min(from.high, point.high) - VALLEY;
        });
    return SLOPES.map(at).find(deep) ?? at(SLOPES[2]);
}

/** The whole crown in pixels, and its tips. */
function inPixels(random: Random): { rows: Rows; tips: Place[] } {
    const half = drawCount(random, SHAPE.half);
    const middle = Math.min(drawCount(random, SHAPE.middle), half);
    const side = Math.min(drawCount(random, SHAPE.side), half);
    const between = half > SHAPE.half[0] && random() < CHANCE.between;
    const peaks = [
        { x: 0, high: middle },
        ...(between
            ? [{ x: drawOne(random, [Math.floor(half / 2), Math.ceil(half / 2)]), high: Math.min(middle, side) }]
            : []),
        { x: half, high: side }
    ];
    const heights = outline(peaks, half);
    const body = Math.min(half, Math.max(middle, side)) < BLOCK ? 1 : drawCount(random, SHAPE.body);
    const high = Math.max(...heights) + body + 1;
    const grid = clear(2 * half + 1, high);
    // Rows counted from the foot: its band, its body, its peaks
    const row = (up: number) => grid[high - 1 - up]!;
    heights.forEach((height, x) => {
        both(row(0), half, x, 'd');
        for (let up = 1; up <= body + height; up++) both(row(up), half, x, 'o');
    });
    if (random() < CHANCE.shoulders) both(row(body), half, half - 1, 'l');
    for (const x of jewelColumns(random, half)) both(row(1), half, x, 'r');
    const cap = random() < CHANCE.capped ? (random() < CHANCE.jewelled ? 'r' : 'l') : undefined;
    if (cap) for (const { x, high: rise } of peaks) both(row(body + rise), half, x, cap);
    const tips = peaks.flatMap(({ x, high: rise }) =>
        (x ? [-x, x] : [0]).map((column) => ({ x: column * CROWN.pixel, y: (body + rise + 0.5) * CROWN.pixel }))
    );
    return { rows: grid.map((letters) => letters.join('')), tips };
}

/** Its band alone in pixels, as wide as its three characters, jewels in its gold. */
function bandInPixels(random: Random): Rows {
    const half = Math.round((1.5 * CROWN.step) / CROWN.pixel - 0.5);
    const gold = Array.from({ length: 2 * half + 1 }, () => 'o');
    for (const x of jewelColumns(random, half)) both(gold, half, x, 'r');
    return [gold.join(''), 'd'.repeat(gold.length)];
}

/** Where the mono font's characters end, in em of their own size, from their baseline: strokes run under it, letters
 * stand on it, a band's line lies over it. */
const FONT = { stroke: -0.14, line: 0.265, cap: 0.7 } as const;

/** Its three points in characters, standing `foot` em over its foot. */
function pointMarks(random: Random, foot: number): Mark[] {
    const [left, right] = Array.from(drawOne(random, GLYPHS.crownSides)) as [string, string];
    // A plain stroke stands between two that lean, never between letters, which it would turn into a word
    const middle = glyph(
        random,
        random() < CHANCE.held ? GLYPHS.crownJewel : GLYPHS.crownPoint + (left === '\\' ? '|' : '')
    );
    return [left, middle, right].map((character, at) => ({
        character,
        x: (at - 1) * CROWN.step,
        y: foot - (/\w/.test(character) ? 0 : FONT.stroke) * CROWN.font,
        jewel: GLYPHS.crownJewel.includes(character)
    }));
}

/** A crown, from these numbers: the same ones, the same crown. */
export function drawCrown(random: Random): Crown {
    const style = drawOne(random, STYLES);
    const lean = Math.round(within(random, LEAN));
    const jewel = Math.floor(within(random, JEWELS)) % 360;
    const palette = colour({ dyes: [GOLD], fixed: { r: `oklch(0.64 0.21 ${jewel})` } }, random);
    const whole = style === 'pixel' ? inPixels(random) : undefined;
    const rows = whole?.rows ?? (style === 'mixed' ? bandInPixels(random) : undefined);
    const marks: Mark[] = [];
    if (style === 'mixed') marks.push(...pointMarks(random, 2.1 * CROWN.pixel));
    if (style === 'ascii') {
        const band = glyph(random, GLYPHS.crownBand);
        const line = [-1, 0, 1].map((at) => ({
            character: band,
            x: at * CROWN.step,
            y: -FONT.line * CROWN.font,
            jewel: false
        }));
        marks.push(...line, ...pointMarks(random, 0.09));
    }
    const tips =
        whole?.tips ??
        marks.slice(-3).map(({ x, y }) => ({ x: x + Math.sign(x) * 0.08, y: y + FONT.cap * CROWN.font }));
    const glints = shuffled(tips, random)
        .slice(0, drawCount(random, GLINT.count))
        .map(({ x, y }) => {
            const every = within(random, GLINT.every);
            return { x, y, every, after: random() * every };
        });
    return { style, lean, jewel, pixels: rows && { rows, palette }, marks, glints };
}
