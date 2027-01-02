// What lives fixed on the seabed, in pixels: starfish, sponge tubes, and an anemone's tentacles and core, from the
// shapes their characters draw (src/tank/seabed/twins.ts). Pure: no page.
import { clear, drawn } from '../../pixel-art/rows.ts';
import type { Rows } from '../../pixel-art/rows.ts';
import { drawCount, within } from '../../world/chance.ts';
import type { Random, Range } from '../../world/chance.ts';
import { COLUMN, FITS } from '../grid.ts';
import type { TubeShape } from '../pieces.ts';
import type { Figure } from './figure.ts';
import { AROUND, framed, ring, spot } from './sheet.ts';
import type { Sheet } from './sheet.ts';

/** A starfish's pixel shape: how many pixels its arms reach from its heart, and how far round it they turn, in
 * radians, up to the angle between two arms. */
const STAR = { arm: [3, 5], turn: [0, (2 * Math.PI) / 5] } as const satisfies Record<string, Range>;

/** An anemone's core in pixels: how many across. */
const CORE = [4, 5] as const satisfies Range;

/** A dye in a hue near `hue`, its tones as the decor's other figures' (src/tank/seabed/figures/). */
function dyed(hue: number, tones: Figure['dyes'][number]['tones']): Figure['dyes'][number] {
    return { hues: [[hue - 8, hue + 8]], tones };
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
    const body: Sheet = new Map();
    for (let k = 0; k < 5; k++) {
        const angle = turn + (k * 2 * Math.PI) / 5;
        for (let step = 0; step <= arm; step++) {
            const x = Math.round(mid + Math.cos(angle) * step);
            const y = Math.round(mid + Math.sin(angle) * step);
            body.set(spot(x, y), 's');
            // Thick at the heart, a pixel at the tip
            if (step < arm / 2) body.set(spot(x + 1, y), 's').set(spot(x, y + 1), 's');
        }
    }
    body.set(spot(mid, mid), 'l');
    return {
        poses: framed([ring(body, AROUND)]),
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
