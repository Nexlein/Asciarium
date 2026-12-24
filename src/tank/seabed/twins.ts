// The seabed's twins (docs/adr/0032-ascii-and-pixel-art-mixed.md): what may be drawn in characters or in pixels, or in
// characters with some of its parts in pixels. A twin in pixels comes from the same shape its characters would draw,
// in the same hues, and takes the same columns; a mixed one keeps its characters and draws some of them as motifs
// (src/tank/seabed/motifs.ts). An anemone in low poly comes from that shape too. Pure: no page.
import { drawCount, within } from '../world/chance.ts';
import type { Random, Range } from '../world/chance.ts';
import { pixelParts } from '../world/mix.ts';
import type { Style } from '../world/mix.ts';
import { clear, drawn } from '../pixel-art/rows.ts';
import type { Rows } from '../pixel-art/rows.ts';
import type { Paint } from '../low-poly/tones.ts';
import { COLUMN, FITS, hasClass } from './grid.ts';
import type { Sprite } from './grid.ts';
import { anemone } from './low-poly/garden.ts';
import type { FacetedAnemone } from './low-poly/garden.ts';
import { tintsOf } from './low-poly/tints.ts';
import type { Tint } from './low-poly/tints.ts';
import * as motifs from './motifs.ts';
import { anglesOf } from './pieces.ts';
import type { AnemoneShape, TubeShape } from './pieces.ts';
import type { Figure } from './pixels.ts';

/** A starfish's pixel shape: how many pixels its arms reach from its heart, and how far round it they turn, in
 * radians, up to the angle between two arms. */
const STAR = { arm: [3, 5], turn: [0, (2 * Math.PI) / 5] } as const satisfies Record<string, Range>;

/** An anemone's core in pixels: how many across. */
const CORE = [4, 5] as const satisfies Range;

/** How many cells of a drawing are of this class. */
export function countOf(sprite: Sprite, cls: string): number {
    return sprite.flat().filter((cell) => hasClass(cell, cls)).length;
}

/** The drawing with its cells of this class, in reading order, drawn as `motif` where `parts` says so. */
export function withMotifs(sprite: Sprite, cls: string, motif: Rows, parts: readonly boolean[]): Sprite {
    let at = 0;
    return sprite.map((line) => line.map((cell) => (hasClass(cell, cls) && parts[at++] ? { ...cell, motif } : cell)));
}

/** The drawing mixed: its cells of this class drawn as `motif`, each by a share the drawing draws, one at least. */
export function mixedWith(sprite: Sprite, cls: string, motif: Rows, random: Random): Sprite {
    return withMotifs(sprite, cls, motif, pixelParts(random, countOf(sprite, cls)));
}

/** A dye in a hue near `hue`, its tones as the decor's other figures' (src/tank/seabed/figures.ts). */
function dyed(hue: number, tones: Figure['dyes'][number]['tones']): Figure['dyes'][number] {
    return { hues: [[hue - 8, hue + 8]], tones };
}

/** A pixel's key in a set of them. */
function key(x: number, y: number): string {
    return `${x} ${y}`;
}

/** Rows from a set of lit pixels: `body` filled, an outline round it, `light` lit over the body. */
function outlined(wide: number, high: number, body: Set<string>, light: Set<string> = new Set()): Rows {
    return drawn(wide, high, (x, y) => {
        if (light.has(key(x, y))) return 'l';
        if (body.has(key(x, y))) return 's';
        const near = [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => body.has(key(x + dx, y + dy))));
        return near ? 'o' : '.';
    });
}

/** The rows without clear rows or columns round them. */
function cropped(rows: Rows): Rows {
    const kept = rows.filter((row) => row.replaceAll('.', '') !== '');
    const filled = (x: number) => kept.some((row) => row[x] !== '.');
    let first = 0;
    let last = kept[0]!.length - 1;
    while (!filled(first)) first++;
    while (!filled(last)) last--;
    return kept.map((row) => row.slice(first, last + 1));
}

/** A starfish's shape: how many pixels its arms reach from its heart, and how far round it they are turned. */
export interface StarShape {
    arm: number;
    turn: number;
}

/** A starfish's shape: arms three to five pixels long, turned any way. */
export function starShape(random: Random): StarShape {
    return { arm: drawCount(random, STAR.arm), turn: within(random, STAR.turn) };
}

/** A starfish in pixels, seen from above: five arms of its shape's length round a lit heart, turned its way, in its
 * piece's hue. */
export function starFigure({ arm, turn }: StarShape, hue: number): Figure {
    const wide = 2 * arm + 5;
    const mid = Math.floor(wide / 2);
    const body = new Set<string>();
    const light = new Set<string>([key(mid, mid)]);
    for (let k = 0; k < 5; k++) {
        const angle = turn + (k * 2 * Math.PI) / 5;
        for (let step = 0; step <= arm; step++) {
            const x = Math.round(mid + Math.cos(angle) * step);
            const y = Math.round(mid + Math.sin(angle) * step);
            body.add(key(x, y));
            // Thick at the heart, a pixel at the tip
            if (step < arm / 2) body.add(key(x + 1, y)).add(key(x, y + 1));
        }
    }
    return {
        poses: [cropped(outlined(wide, wide, body, light))],
        dyes: [dyed(hue, { o: { l: 0.42, c: 0.1 }, s: { l: 0.7, c: 0.15 }, l: { l: 0.88, c: 0.09 } })],
        facing: 'front'
    };
}

/** Sponge tubes in pixels, from the shape their characters draw: each pipe as many columns wide and rows high, its
 * walls, its open mouth darker, its rim lit, in the piece's hue. */
export function tubeFigure({ pipes, round, thick }: TubeShape, hue: number): Figure {
    // Each pipe the columns its characters take, less a pixel to stand apart, and its rows; its rim half a row over
    // them, where its characters' rim line is drawn
    const over = FITS.up / 2;
    const tall = Math.max(...pipes.map(({ height }) => height)) * FITS.up + over;
    let col = 0;
    const laid = pipes.map(({ inside, height }) => {
        const pipe = {
            from: Math.round(col * COLUMN),
            span: Math.floor((inside + 2) * COLUMN) - 1,
            top: tall - height * FITS.up - over
        };
        col += inside + 3;
        return pipe;
    });
    const wide = Math.max(...laid.map(({ from, span }) => from + span));
    const rows = clear(wide, tall);
    const wall = thick ? 2 : 1;
    for (const { from, span, top } of laid)
        for (let y = top; y < tall; y++)
            for (let x = 0; x < span; x++) {
                const rim = y < top + 2;
                const corner = round && y === top && (x === 0 || x === span - 1);
                const inner = x >= wall && x < span - wall;
                rows[y]![from + x] = corner ? '.' : rim ? (inner && y === top + 1 ? 'd' : 'l') : inner ? 's' : 'o';
            }
    return {
        poses: [rows.map((row) => row.join(''))],
        dyes: [
            dyed(hue, {
                o: { l: 0.4, c: 0.08 },
                s: { l: 0.6, c: 0.11 },
                l: { l: 0.8, c: 0.09 },
                d: { l: 0.28, c: 0.06 }
            })
        ],
        facing: 'front'
    };
}

/** A tentacle's bead, in pixels each way. */
const BEAD = 2;

/** An anemone's tentacle in pixels, as long as its characters: a stem of `length` rows and its bead's, drawn at `angle`
 * degrees from upright, its bead at the tip, leaning in towards the middle as the stem leans out, so a tentacle and
 * its twin across the anemone mirror each other; its foot the middle of its bottom row, which the page turns it round.
 * Its letters are tones of the tentacle's colour, the bead's the tip's (TONES in src/tank/pixel-art/rows.ts). */
export function tentacle(angle: number, length: number): Rows {
    // Upright, the stem and the rows of its bead over it span the rows its characters take
    const steps = (length + 1) * FITS.up - BEAD - 1;
    const rad = (angle * Math.PI) / 180;
    const reach = Math.ceil(Math.abs(Math.sin(rad)) * steps) + 1;
    const wide = 2 * reach + 1;
    const high = Math.ceil(Math.cos(rad) * steps) + BEAD + 1;
    const rows = clear(wide, high);
    let tip = { x: reach, y: high - 1 };
    for (let step = 0; step <= steps; step++) {
        tip = { x: reach + Math.round(Math.sin(rad) * step), y: high - 1 - Math.round(Math.cos(rad) * step) };
        rows[tip.y]![tip.x] = 'o';
    }
    // The bead over the tip, the stem's end under it: the drawing leaves it room either way
    const from = tip.x > reach ? tip.x - BEAD + 1 : tip.x;
    for (let dy = 1; dy <= BEAD; dy++) for (let dx = 0; dx < BEAD; dx++) rows[tip.y - dy]![from + dx] = 't';
    return rows.map((row) => row.join(''));
}

/** An anemone's core: a column four or five pixels across and a row of characters high, from its tentacles' feet to
 * the sand, as its character's ink is; its top rounded, lit down its left, shaded down its right. In tones of the
 * anemone's colour, as a motif's (TONES in src/tank/pixel-art/rows.ts). */
export function core(random: Random): Rows {
    const wide = drawCount(random, CORE);
    return drawn(wide, FITS.up, (x, y) => {
        const end = x === 0 || x === wide - 1;
        if (y === 0 && end) return '.';
        if (x === 1) return 'l';
        return x === wide - 1 ? 'd' : 'o';
    });
}

/** How an anemone is drawn: in characters; in pixels, each tentacle at its angle over its core; in low poly, its
 * tentacles behind its body; or in characters, the beads of some of its tentacles in pixels. */
export type AnemoneDrawing =
    | { style: 'ascii' }
    | { style: 'pixel'; tentacles: Rows[]; core: Rows }
    | ({ style: 'facets'; paints: Readonly<Record<Tint, Paint>> } & FacetedAnemone)
    | { style: 'mixed'; beads: boolean[]; bead: Rows };

/** An anemone of this shape and hue, drawn in this style, what is not characters with `random`. */
export function anemoneDrawing(style: Style, shape: AnemoneShape, hue: number, random: Random): AnemoneDrawing {
    if (style === 'pixel')
        return { style, tentacles: anglesOf(shape).map((angle) => tentacle(angle, shape.length)), core: core(random) };
    if (style === 'facets') return { style, ...anemone(random, shape), paints: tintsOf(random, hue) };
    if (style === 'mixed') return { style, beads: pixelParts(random, shape.tentacles), bead: motifs.bead(random) };
    return { style };
}
