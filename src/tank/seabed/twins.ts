// The seabed's twins (docs/adr/0032-ascii-and-pixel-art-mixed.md): what may be drawn in characters or in pixels, or in
// characters with some of its parts in pixels. A twin in pixels comes from the same shape its characters would draw,
// in the same hues, and takes the same columns; a mixed one keeps its characters and draws some of them as motifs
// (src/tank/motifs.ts). Pure: no page.
import type { Random } from '../chance.ts';
import { pixelParts } from '../mix.ts';
import type { Sprite } from './grid.ts';
import type { TubeShape } from './pieces.ts';
import type { Figure, Rows } from './pixels.ts';

/** How many cells of a drawing are of this class. */
export function countOf(sprite: Sprite, cls: string): number {
    return sprite.flat().filter((cell) => cell.cls.split(' ').includes(cls)).length;
}

/** The drawing with its cells of this class, in reading order, drawn as `motif` where `parts` says so. */
export function withMotifs(sprite: Sprite, cls: string, motif: Rows, parts: readonly boolean[]): Sprite {
    let at = 0;
    return sprite.map((line) =>
        line.map((cell) => (cell.cls.split(' ').includes(cls) && parts[at++] ? { ...cell, motif } : cell))
    );
}

/** The drawing mixed: its cells of this class drawn as `motif`, each by a share the drawing draws, one at least. */
export function mixedWith(sprite: Sprite, cls: string, motif: Rows, random: Random): Sprite {
    return withMotifs(sprite, cls, motif, pixelParts(random, countOf(sprite, cls)));
}

/** A dye in a hue near `hue`, its tones as the decor's other figures' (src/tank/seabed/pixels.ts). */
function dyed(hue: number, tones: Figure['dyes'][number]['tones']): Figure['dyes'][number] {
    return { hues: [[hue - 8, hue + 8]], tones };
}

/** A pixel's key in a set of them. */
function key(x: number, y: number): string {
    return `${x} ${y}`;
}

/** Rows from a set of lit pixels: `body` filled, an outline round it, `light` lit over the body. */
function outlined(wide: number, high: number, body: Set<string>, light: Set<string> = new Set()): Rows {
    return Array.from({ length: high }, (_row, y) =>
        Array.from({ length: wide }, (_column, x) => {
            if (light.has(key(x, y))) return 'l';
            if (body.has(key(x, y))) return 's';
            const near = [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => body.has(key(x + dx, y + dy))));
            return near ? 'o' : '.';
        }).join('')
    );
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

/** A starfish in pixels, seen from above: five arms of a drawn length round a lit heart, turned a drawn way, in its
 * piece's hue. */
export function starFigure(random: Random, hue: number): Figure {
    const arm = 3 + Math.floor(random() * 3);
    const turn = random() * ((2 * Math.PI) / 5);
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
        faces: 'front',
        sinks: 0
    };
}

/** Sponge tubes in pixels, from the shape their characters draw: each pipe as many columns wide and rows high, its
 * walls, its open mouth darker, its rim lit, in the piece's hue. */
export function tubeFigure({ pipes, round, thick }: TubeShape, hue: number): Figure {
    // A column is 3.5 pixels or more, a row 6: each pipe the columns its characters take, less a pixel to stand apart
    const tall = Math.max(...pipes.map(({ height }) => height)) * 6 + 3;
    let col = 0;
    const laid = pipes.map(({ inside, height }) => {
        const pipe = {
            from: Math.round(col * 3.5),
            span: Math.floor((inside + 2) * 3.5) - 1,
            top: tall - height * 6 - 3
        };
        col += inside + 3;
        return pipe;
    });
    const wide = Math.max(...laid.map(({ from, span }) => from + span));
    const rows = Array.from({ length: tall }, () => Array.from({ length: wide }, () => '.'));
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
        faces: 'front',
        sinks: 0
    };
}

/** An anemone's tentacle in pixels: a stem `length` rows of characters long, drawn at `angle` degrees from upright,
 * its bead at the tip; its foot the middle of its bottom row, which the page turns it round. Its letters are tones of
 * the tentacle's colour, the bead's the tip's (src/tank/motifs.ts). */
export function tentacle(angle: number, length: number): Rows {
    const steps = (length + 1) * 5;
    const rad = (angle * Math.PI) / 180;
    const reach = Math.ceil(Math.abs(Math.sin(rad)) * steps) + 1;
    const wide = 2 * reach + 1;
    const high = Math.ceil(Math.cos(rad) * steps) + 3;
    const rows = Array.from({ length: high }, () => Array.from({ length: wide }, () => '.'));
    let tip = { x: reach, y: high - 1 };
    for (let step = 0; step <= steps; step++) {
        tip = { x: reach + Math.round(Math.sin(rad) * step), y: high - 1 - Math.round(Math.cos(rad) * step) };
        rows[tip.y]![tip.x] = 'o';
    }
    // The bead: two pixels by two over the tip, the stem's end under it
    for (const [dx, dy] of [
        [0, -1],
        [1, -1],
        [0, -2],
        [1, -2]
    ] as const) {
        const x = Math.min(wide - 1, Math.max(0, tip.x + dx - (tip.x > reach ? 1 : 0)));
        const y = tip.y + dy;
        if (y >= 0) rows[y]![x] = 't';
    }
    return rows.map((row) => row.join(''));
}
