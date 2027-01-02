// What lies on the sand in pixel art, each drawn from its rules: a cockle, a spiral shell, a scallop, a clam that opens
// on its pearl, an urchin and pebbles. Their low poly twins: ../low-poly/shells.ts. Pure: no page.
import { between, drawCount, within } from '../../world/chance.ts';
import type { Random, Range } from '../../world/chance.ts';
import type { Figure } from '../pixels.ts';
import { spot, ring, painted, framed, moved, over, coil } from './sheet.ts';
import type { Sheet } from './sheet.ts';

/** The ranges each is drawn within, in pixels unless said: a count is a whole number, each as likely, the ends
 * included; a size or an angle any number between. */
export const SHAPES = {
    /** A cockle: its shell's half width inside its outline, its height, and its ribs, odd so they fan evenly; how round
     * its dome is (2 an oval's, less a pointed top, more a square one), and how far under its foot its ribs fan from,
     * in rows (less than 0, over it), never as high as its first row's middle, so its two sides stay alike; where its
     * growth band runs, if it has one, a share of the way out from the middle of its foot. */
    cockle: { half: [2, 4], high: [3, 5], ribs: [3, 7], round: [1.6, 2.4], hinge: [-0.4, 0.4], band: [0.4, 0.8] },
    /** A spiral shell: its width, how much less high it is, and how far its coil's turns lie apart. */
    spiral: { wide: [8, 11], flatter: [0, 2], pitch: [2, 2.6] },
    /** A scallop: how far its fan reaches from its hinge, how wide it opens (degrees either side of upright), its
     * ribs, odd, and its ears' half width. */
    scallop: {
        reach: [7, 9],
        spread: [44, 56],
        ribs: [5, 9],
        ears: [2, 3]
    },
    /** A clam: its half width, its top shell's rows, its bottom's, how far it gapes open, and its pearl's rows, never
     * more than it gapes; how round its top shell is (2 an oval's, as the cockle's), the share of its rows lit from its
     * top (on three rows its top one or two, on four one to three), and how many columns each turn of its lip's frill
     * takes. */
    clam: {
        half: [4, 6],
        top: [3, 4],
        bottom: [2, 3],
        gape: [2, 3],
        pearl: [1, 2],
        round: [1.6, 2.4],
        lit: [0.25, 0.75],
        frill: [1, 3]
    },
    /** An urchin: its body's half width and rows, how many spines, and how long each is. */
    urchin: {
        half: [3, 4],
        high: [3, 4],
        spines: [6, 10],
        spine: [2, 3],
        turn: [-0.25, 0.25]
    },
    /** Pebbles: how many side by side, each one's width, and its height, never more than its width less one. */
    pebbles: { stones: [1, 3], wide: [4, 7], high: [3, 6] }
} as const satisfies Record<string, Record<string, Range>>;

/** The share of a still thing's height the sand may cover at most: less than half, its top always out. */
const SINKS = { cockle: 0.4, spiral: 0.375, scallop: 0.27 } as const;

/** How often a cockle has a pale growth band across its ribs, from 0 to 1. */
const COCKLE_BANDED = 0.5;

/** A cockle, its ribs up: a low dome on a flat foot, its ribs fanned from the middle of its foot. */
export function cockle(random: Random): Figure {
    const shape = SHAPES.cockle;
    const half = drawCount(random, shape.half);
    const high = Math.min(drawCount(random, shape.high), half + 2);
    const [fewest, most] = shape.ribs;
    const ribs = 2 * drawCount(random, [(fewest - 1) / 2, Math.min(half, (most - 1) / 2)]) + 1;
    const round = within(random, shape.round);
    const hinge = within(random, shape.hinge);
    // Its ribs light and shade by turns, the outer ones either; now and then a pale growth band across them
    const [even, odd] = random() < 0.5 ? ['s', 'l'] : ['l', 's'];
    const band = random() < COCKLE_BANDED ? within(random, shape.band) : undefined;
    // How far out from the middle of its foot a pixel lies, 1 on its edge
    const out = (x: number, y: number) =>
        (Math.abs(x / (half + 0.5)) ** round + Math.abs((y + 0.5) / high) ** round) ** (1 / round);
    const shell = painted(
        new Map(),
        [-half, -high, half, -1],
        (x, y) => out(x, y) <= 1,
        (x, y) => {
            // The band a row wide
            if (band !== undefined && Math.abs(out(x, y) - band) * high < 0.5) return 'l';
            return Math.floor(Math.atan2(hinge - (y + 0.5), x) / (Math.PI / ribs)) % 2 ? odd : even;
        }
    );
    const [rows] = framed([ring(shell)]);
    return {
        poses: [rows],
        dyes: [
            {
                hues: [
                    [24, 74],
                    [153, 203],
                    [276, 326]
                ],
                tones: {
                    o: { l: 0.35, c: 0.056, turn: 6 },
                    l: { l: 0.93, c: 0.047, turn: 7 },
                    s: { l: 0.72, c: 0.101 }
                }
            }
        ],
        facing: 'front',
        sinks: Math.floor(rows.length * SINKS.cockle)
    };
}

/** A spiral shell's coil, of its drawn size. */
export function spiralShell(random: Random, wide: number): Sheet {
    const shape = SHAPES.spiral;
    return coil(random, wide, wide - drawCount(random, shape.flatter), within(random, shape.pitch));
}

/** A spiral shell, coiled one way. */
export function spiral(random: Random): Figure {
    const [rows] = framed([spiralShell(random, drawCount(random, SHAPES.spiral.wide))]);
    return {
        poses: [rows],
        dyes: [
            {
                hues: [
                    [24, 113],
                    [312, 362]
                ],
                tones: { o: { l: 0.35, c: 0.066 }, l: { l: 0.92, c: 0.061, turn: 4 }, s: { l: 0.72, c: 0.111 } }
            }
        ],
        facing: 'left',
        sinks: Math.floor(rows.length * SINKS.spiral)
    };
}

/** How far a pixel of a scallop's fan is turned from upright over its hinge at 0, 0, in radians. */
function fanAngle(x: number, y: number): number {
    return Math.atan2(x, -(y - 0.5));
}

/** A scallop, its ribs fanned to its hinge: a fan round the hinge, two ears under it. */
export function scallop(random: Random): Figure {
    const shape = SHAPES.scallop;
    const reach = within(random, shape.reach);
    const spread = (within(random, shape.spread) * Math.PI) / 180;
    const [fewest, most] = shape.ribs;
    const ribs = 2 * drawCount(random, [(fewest - 1) / 2, (most - 1) / 2]) + 1;
    const ears = drawCount(random, shape.ears);
    const side = Math.ceil(reach);
    // The hinge at 0, 0: the fan over it, upright either side by `spread`
    const fan = (x: number, y: number) => Math.hypot(x, y - 0.5) <= reach && Math.abs(fanAngle(x, y)) <= spread;
    const shell = painted(new Map(), [-side, -side, side, -1], fan, (x, y) =>
        Math.floor((fanAngle(x, y) + spread) / ((2 * spread) / ribs)) % 2 ? 'l' : 's'
    );
    painted(
        shell,
        [-ears - 1, 0, ears + 1, 0],
        () => true,
        (x) => (Math.abs(x) === ears ? 'l' : 's')
    );
    const [rows] = framed([ring(shell)]);
    return {
        poses: [rows],
        dyes: [
            {
                hues: [[-26, 106]],
                tones: { o: { l: 0.38, c: 0.101 }, l: { l: 0.89, c: 0.087, turn: 7 }, s: { l: 0.73, c: 0.151 } }
            }
        ],
        facing: 'front',
        sinks: Math.floor(rows.length * SINKS.scallop)
    };
}

/** A clam, shut, then open on its pearl: a domed top shell over a shallow bottom one, the top lifted on a dark
 * mouth when open. */
export function clam(random: Random): Figure {
    const shape = SHAPES.clam;
    const half = drawCount(random, shape.half);
    const top = drawCount(random, shape.top);
    const bottom = drawCount(random, shape.bottom);
    const gape = drawCount(random, shape.gape);
    const pearl = drawCount(random, shape.pearl);
    const round = within(random, shape.round);
    const lit = within(random, shape.lit);
    // Its lip's frill: lit and shaded by turns, each turn `frill` columns wide, from its middle out, either way first
    const frill = drawCount(random, shape.frill);
    const first = random() < 0.5 ? 0 : 1;
    const lip = (x: number) => ((Math.floor(Math.abs(x) / frill) + first) % 2 ? 's' : 'l');
    // The top shell's rows -top to -1, its first `lit` share of them lit, one at least, one left shaded at least; its
    // lip on row 0; the bottom's from row 1 down
    const litRows = Math.min(top - 1, Math.max(1, Math.round(top * lit)));
    const upper = ring(
        painted(
            new Map(),
            [-half, -top, half, -1],
            (x, y) => Math.abs(x / (half + 0.5)) ** round + Math.abs((y + 0.5) / top) ** round <= 1,
            (_x, y) => (y < litRows - top ? 'l' : 's')
        )
    );
    const lower = ring(
        painted(
            new Map(),
            [-half, 1, half, bottom],
            (x, y) => (x / (half + 0.5)) ** 2 + ((y - 0.5) / (bottom + 0.5)) ** 2 <= 1,
            (x, y) => (y === 1 ? lip(x) : 's')
        )
    );
    // Open: the top shell lifted on the mouth, dark, the pearl on its floor, the bottom shell's lip under it
    const mouth = painted(
        new Map(),
        [-half, 1 - gape, half, 0],
        (x, y) => Math.abs(x) <= half - (y === 0 ? 2 : 1),
        (x, y) => (Math.abs(x) <= 1 && y > -pearl ? 'w' : 'd')
    );
    const open = over(over(moved(upper, 0, -gape), lower), mouth);
    return {
        poses: framed([over(upper, lower), open]),
        dyes: [
            {
                hues: [
                    [25, 109],
                    [287, 337]
                ],
                tones: { o: { l: 0.33, c: 0.049 }, l: { l: 0.9, c: 0.049, turn: 8 }, s: { l: 0.72, c: 0.081 } }
            }
        ],
        fixed: { d: '#3a2018', w: '#fffaf0' },
        facing: 'front'
    };
}

/** A sea urchin, its spines out: a low dome, its knobs lit, spines all round its top, each of its own length. */
export function urchin(random: Random): Figure {
    const shape = SHAPES.urchin;
    const half = drawCount(random, shape.half);
    const high = drawCount(random, shape.high);
    const spines = drawCount(random, shape.spines);
    const inside = (x: number, y: number) => (x / (half + 0.5)) ** 2 + ((y + 0.5) / high) ** 2 <= 1;
    const body = ring(
        painted(new Map(), [-half, -high, half, -1], inside, (x, y) => ((x + 2 * y) % 4 === 0 && y < -1 ? 'l' : 'p'))
    );
    // Spines spread over its top, from level on one side to level on the other, each turned a little its own way,
    // straight out from just past its outline
    const sheet = new Map(body);
    const step = Math.PI / spines;
    for (let k = 0; k < spines; k++) {
        const angle = step * (k + 0.5) + between(random, step * shape.turn[0], step * shape.turn[1]);
        const length = drawCount(random, shape.spine);
        const [dx, dy] = [Math.cos(angle), -Math.sin(angle)];
        const [fromX, fromY] = [dx * (half + 1.5), -0.5 + dy * (high + 0.5)];
        const pace = 1 / Math.max(Math.abs(dx), Math.abs(dy));
        for (let i = 1; i <= length; i++) {
            const key = spot(Math.round(fromX + dx * i * pace), Math.min(-1, Math.round(fromY + dy * i * pace)));
            if (!sheet.has(key)) sheet.set(key, 's');
        }
    }
    return {
        poses: framed([sheet]),
        dyes: [
            {
                hues: [
                    [-2, 48],
                    [128, 178],
                    [281, 331]
                ],
                tones: {
                    o: { l: 0.23, c: 0.047 },
                    s: { l: 0.67, c: 0.14 },
                    p: { l: 0.37, c: 0.096 },
                    l: { l: 0.57, c: 0.119 }
                }
            }
        ],
        facing: 'front'
    };
}

/** One to three pebbles side by side, a column apart, each of its own size: an oval outlined, its top left lit. */
export function pebbles(random: Random): Figure {
    const shape = SHAPES.pebbles;
    const ovals = Array.from({ length: drawCount(random, shape.stones) }, () => {
        // Never smaller than an outline round a lit middle, never taller than wide
        const width = drawCount(random, shape.wide);
        const [lowest, highest] = shape.high;
        const height = drawCount(random, [lowest, Math.min(highest, width - 1)]);
        const inside = (x: number, y: number) =>
            ((x + 0.5 - width / 2) / (width / 2)) ** 2 + ((y + 0.5 - height / 2) / (height / 2)) ** 2 <= 1;
        return Array.from({ length: height }, (_row, y) =>
            Array.from({ length: width }, (_column, x) => {
                if (!inside(x, y)) return '.';
                const edge = [inside(x - 1, y), inside(x + 1, y), inside(x, y - 1), inside(x, y + 1)].includes(false);
                if (edge) return 'o';
                return x < width / 2 && y < height / 2 ? 'l' : 's';
            }).join('')
        );
    });
    const height = Math.max(...ovals.map((oval) => oval.length));
    // Side by side, each on the foot row
    const rows = Array.from({ length: height }, (_, y) =>
        ovals.map((oval) => oval[y - height + oval.length] ?? '.'.repeat(oval[0]!.length)).join('.')
    );
    return {
        poses: [rows],
        dyes: [
            {
                hues: [[0, 360]],
                tones: { o: { l: 0.34, c: 0.02 }, l: { l: 0.85, c: 0.03 }, s: { l: 0.65, c: 0.04 } }
            }
        ],
        facing: 'front',
        // The shortest one's lit middle always shows
        sinks: Math.floor((Math.min(...ovals.map((oval) => oval.length)) - 1) / 2)
    };
}
