// The seabed's small creatures and things in pixel art (docs/adr/0045-pixel-creatures-from-rules.md), each drawn on
// the spot from its rules and the ranges below with the floor's random, as the bottle, the chest and the pebbles at
// the end are (docs/adr/0030-the-decor-is-generated-from-rules.md), their parts drawn as well as their sizes, so a
// floor seldom draws a crab or a shell another drew
// (docs/adr/0060-figures-drawn-from-enough-parts-to-seldom-repeat.md). A figure keeps its silhouette, its letters and
// its hues (src/tank/pixel-art/dyes.ts); its poses come from the same drawn sizes, so a creature that moves stays
// itself. Pure: no page.
import { keysOf } from '../../../shared/json.ts';
import { between, drawCount, drawUpTo, drawWeighted, mapAll, within } from '../world/chance.ts';
import type { Random, Range } from '../world/chance.ts';
import { drawn } from '../pixel-art/rows.ts';
import type { Rows } from '../pixel-art/rows.ts';
import type { Dye } from '../pixel-art/dyes.ts';
import type { Figure } from './pixels.ts';

/** The ranges each figure is drawn within, in pixels unless said: a count is a whole number, each as likely, the ends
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
    /** An anchor: its shank's length under the stock, its stock's half width, its arms' reach and how far they curve
     * up, their flukes three rows under the stock at least, and its ring's hole. */
    anchor: {
        shank: [7, 10],
        stock: [3, 5],
        arms: [3, 5],
        curve: [2, 4],
        hole: [1, 2]
    },
    /** A snail: its shell's width, its foot's rows, its neck's, its feelers' length, its tail past the shell. */
    snail: {
        shell: [7, 9],
        foot: [1, 2],
        neck: [2, 3],
        feelers: [2, 3],
        tail: [1, 2]
    },
    /** A hermit crab: its shell's width, its claw's width and rows, and its eye stalks' length. */
    hermit: {
        shell: [7, 9],
        claw: [2, 3],
        pincer: [2, 3],
        stalk: [2, 3]
    },
    /** A crab: its body's half width and rows, its claws' width, its legs a side, its eye stalks' length from the
     * outline of its shell up; when it stops, how many rows it lifts its claws and how far it opens its pincers, the
     * two together no higher than `CLAWS_UP`; how many columns of its back's top row its shine reaches from its middle,
     * and the share of its back under it spotted. */
    crab: {
        half: [4, 5],
        rows: [3, 4],
        claw: [3, 4],
        legs: [3, 4],
        stalk: [1, 2],
        lift: [1, 3],
        reach: [1, 3],
        shine: [1, 3],
        spots: [0, 0.3]
    },
    /** A seahorse: its head's half width, its snout's length, its belly's half width and half height, its tail's length
     * before it curls, and its curl's reach. */
    seahorse: {
        head: [1.5, 2.2],
        snout: [3, 4],
        belly: [1.7, 2.4],
        deep: [2.2, 3],
        tail: [2, 3],
        curl: [1, 1.5]
    },
    /** A shrimp: its head's radius and its tail's at its end; its spine's length, longer by up to `longer` as far as
     * it curls; how far it bends curled up (degrees), and how far a little curled, a share of that; its tail's
     * segments, and its fan's rows; its legs, and a little curled one's, whose lifted head end leaves only two columns
     * under its chest as low as its belly, and their length; how far its feelers reach forward, rise over its head
     * and arch back, or, curled up, rise `low` and sweep `forward` instead; the inner one that share as long or, curled
     * up, its far end `apart` rows under the outer one's. */
    shrimp: {
        head: [3.2, 3.6],
        tail: [1.2, 1.6],
        length: [13, 15],
        longer: [3, 5],
        bend: [190, 215],
        bent: [0.25, 0.45],
        segments: [4, 6],
        fan: [3, 4],
        legs: [2, 3],
        bentLegs: [2, 2],
        leg: [2, 3],
        reach: [3, 5],
        rise: [6, 8],
        back: [10, 13],
        low: [3.5, 5],
        forward: [6, 9],
        inner: [0.7, 0.8],
        apart: [2, 3]
    },
    /** A bottle: its neck's rows, and its body's, room for its message (`MESSAGE`) and a row; its width, its outline
     * included, and its width holding a message, room for it across inside beside its shine. */
    bottle: { neck: [3, 7], body: [7, 11], wide: [7, 9], posted: [8, 9] },
    /** A chest: its half width, its box's rows under its lid, how far in its bands lie, and its planks' rows; its
     * lock's half width and rows, how many bands a side and how far in from the first the second lies. */
    chest: {
        half: [7, 9],
        body: [5, 7],
        band: [2, 3],
        seam: [2, 3],
        lock: [1, 2],
        hasp: [2, 3],
        bands: [1, 2],
        apart: [2, 3]
    },
    /** Pebbles: how many side by side, each one's width, and its height, never more than its width less one. */
    pebbles: { stones: [1, 3], wide: [4, 7], high: [3, 6] }
} as const satisfies Record<string, Record<string, Range>>;

/** The share of a still thing's height the sand may cover at most: less than half, its top always out. */
const SINKS = { cockle: 0.4, spiral: 0.375, scallop: 0.27, anchor: 0.18, bottle: 1 / 3 } as const;

/** How often a bottle takes a look, from 0 to 1: corked; holding a message, of those corked; part full, of all, never
 * with a message. */
const BOTTLE = { corked: 0.7, message: 0.5, full: 0.4 } as const;

/** How often a cockle has a pale growth band across its ribs, from 0 to 1. */
const COCKLE_BANDED = 0.5;

/** How many rows over its body a stopped crab's claws and open pincers reach, at most: its lift and its pincers'
 * reach together, so it stays within its size. */
const CLAWS_UP = 4;

/** A seahorse's head's half height, in rows: the same for every seahorse, so the rows its eye and its snout are drawn
 * on always lie in it; its half width is drawn (`head` in SHAPES). */
const SEAHORSE_HEAD = 1.7;

/** How often a shrimp is drawn each way, from 0 to 1: long and straight, a little curled, or curled up, which
 * rests where it lies. */
const SHRIMP = { long: 0.4, bent: 0.4, curled: 0.2 } as const;

/** How a walking shrimp's head end is lifted till its tail is no lower than its belly, in degrees: a step at a time,
 * up to `most`. */
const HEAD_LIFT = { step: 2, most: 50 } as const;

/** How a shrimp's body is drawn from its sizes. Along its spine, as shares of its length: its head and chest the first
 * `fore`, its tail bent from `bends` on, the spine traced at `points` points. Across it, from its back at -1 to its
 * belly at 1: darker past `belly`, pale short of `back` on its head and every other segment of its tail, a line at the
 * first `line` of each segment. Its fan's pixels `fan` apart sideways; its cap from `cap[0]` to `cap[1]` columns over
 * its head; its eye `ahead` and `up` of its head's radius from its middle. A walker's inner feeler `behind` columns
 * back and its far end `higher` rows up; each feeler traced in `steps`. Its legs every `apart` columns, from column
 * `from` back. `fore` stays one number: it sets where a little curled shrimp's belly row ends, which its two legs
 * (`bentLegs`) were found for; a range would need that re-proved at both its ends. */
const SHRIMP_BODY = {
    fore: 0.3,
    bends: 0.35,
    points: 80,
    belly: 0.45,
    back: -0.3,
    line: 0.14,
    fan: 0.8,
    cap: [-2, 1],
    eye: { ahead: 0.25, up: 0.35 },
    inner: { behind: 2, higher: 1 },
    steps: 100,
    legs: { from: -1, apart: 2 }
} as const;

/** Pixels as drawn, by where they lie, a letter at each: where the figure's box falls comes after (`framed`). */
type Sheet = Map<string, string>;

/** A pixel's key in a sheet. */
function spot(x: number, y: number): string {
    return `${x} ${y}`;
}

/** Where a pixel lies, from its key. */
function where(key: string): [number, number] {
    const [x, y] = key.split(' ').map(Number);
    return [x!, y!];
}

/** The four pixels across from one: right, left, under and over. */
const ACROSS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
] as const;

/** The sheet with an outline round what it holds: every clear pixel beside one, across, lit `o`. */
function ring(sheet: Sheet): Sheet {
    const out = new Map(sheet);
    for (const key of sheet.keys()) {
        const [x, y] = where(key);
        for (const [dx, dy] of ACROSS) if (!out.has(spot(x + dx, y + dy))) out.set(spot(x + dx, y + dy), 'o');
    }
    return out;
}

/** The pixels within a box where `inside` says, each lit as `letter` says. */
function painted(
    sheet: Sheet,
    [left, top, right, bottom]: [number, number, number, number],
    inside: (x: number, y: number) => boolean,
    letter: (x: number, y: number) => string
): Sheet {
    for (let y = top; y <= bottom; y++)
        for (let x = left; x <= right; x++) if (inside(x, y)) sheet.set(spot(x, y), letter(x, y));
    return sheet;
}

/** The sheet with each pixel mirrored across the column `axis` is drawn about (half columns for an even width). */
function mirrored(sheet: Sheet, axis: number): Sheet {
    const out = new Map(sheet);
    for (const [key, letter] of sheet) {
        const [x, y] = where(key);
        out.set(spot(2 * axis - x, y), letter);
    }
    return out;
}

/** The poses as rows in the one box round all of them: the same size, each in place over the others. */
function framed(sheets: readonly [Sheet, ...Sheet[]]): [Rows, ...Rows[]] {
    const points = sheets.flatMap((sheet) => [...sheet.keys()].map(where));
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    const [wide, high] = [Math.max(...xs) - left + 1, Math.max(...ys) - top + 1];
    return mapAll(sheets, (sheet) => drawn(wide, high, (x, y) => sheet.get(spot(x + left, y + top)) ?? '.'));
}

/** A coiled shell `wide` by `high`, its box from 0, 0: its outline, a coil from its middle out to it, `pitch` pixels
 * a turn, started at an angle drawn, lit at its top left, shaded the rest. */
function coil(random: Random, wide: number, high: number, pitch: number): Sheet {
    const [cx, cy] = [(wide - 1) / 2, (high - 1) / 2];
    const inside = (x: number, y: number) => ((x - cx) / (wide / 2)) ** 2 + ((y - cy) / (high / 2)) ** 2 <= 1;
    const sheet: Sheet = new Map();
    painted(sheet, [0, 0, wide - 1, high - 1], inside, (x, y) => {
        if (ACROSS.some(([dx, dy]) => !inside(x + dx, y + dy))) return 'o';
        return (x - cx) / wide + (y - cy) / high < -0.15 ? 'l' : 's';
    });
    // The coil, from the middle out to the outline, its turns `pitch` apart
    const reach = Math.min(wide, high) / 2 - 1;
    const turns = (reach / pitch) * 2 * Math.PI;
    const start = random() * 2 * Math.PI;
    for (let angle = 0; angle <= turns; angle += 0.05) {
        const share = angle / turns;
        const x = Math.round(cx + share * (wide / 2 - 1) * Math.cos(start + angle));
        const y = Math.round(cy + share * (high / 2 - 1) * Math.sin(start + angle));
        if (sheet.has(spot(x, y))) sheet.set(spot(x, y), 'o');
    }
    return sheet;
}

/** A sheet moved by `dx`, `dy`. */
function moved(sheet: Sheet, dx: number, dy: number): Sheet {
    return new Map([...sheet].map(([key, letter]) => [spot(where(key)[0] + dx, where(key)[1] + dy), letter]));
}

/** `top` drawn over `under`: where both have a pixel, `top`'s. */
function over(under: Sheet, top: Sheet): Sheet {
    return new Map([...under, ...top]);
}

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
function spiralShell(random: Random, wide: number): Sheet {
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

/** An anchor, standing on its flukes: its ring, its stock across, its shank down to its crown, its arms curving up
 * either side to their flukes. */
export function anchor(random: Random): Figure {
    const shape = SHAPES.anchor;
    const hole = drawCount(random, shape.hole);
    const stock = drawCount(random, shape.stock);
    const shank = drawCount(random, shape.shank);
    const arms = drawCount(random, shape.arms);
    const curve = drawCount(random, shape.curve);
    // The ring's band round its hole, rows 0 to hole + 1; the stock under it; the shank from there to the crown
    const sheet: Sheet = new Map();
    for (let y = 0; y <= hole + 1; y++) for (const x of [-1, 0, 1]) sheet.set(spot(x, y), 'm');
    const stockAt = hole + 3;
    for (let x = -stock; x <= stock; x++) sheet.set(spot(x, stockAt), x === 0 ? 'l' : 'm');
    const crown = stockAt + shank;
    for (let y = stockAt + 1; y <= crown; y++) sheet.set(spot(0, y), 'l');
    sheet.set(spot(0, crown), 'm');
    // Each arm a curve up from the crown, a fluke at its tip
    let last = crown;
    for (let x = 1; x <= arms; x++) {
        const y = crown - Math.round(curve * (x / arms) ** 2);
        for (let fill = y; fill <= last; fill++) sheet.set(spot(x, fill), 'l');
        last = y;
    }
    sheet.set(spot(arms, last - 1), 'l');
    sheet.set(spot(arms + 1, last), 'l');
    const outlined = ring(mirrored(sheet, 0));
    for (let y = 1; y <= hole; y++) outlined.delete(spot(0, y));
    const [rows] = framed([outlined]);
    return {
        poses: [rows],
        dyes: [
            {
                hues: [
                    [26, 76],
                    [143, 193],
                    [219, 269]
                ],
                tones: { o: { l: 0.29, c: 0.026 }, m: { l: 0.54, c: 0.049 }, l: { l: 0.71, c: 0.049 } }
            }
        ],
        facing: 'front',
        sinks: Math.floor(rows.length * SINKS.anchor)
    };
}

/** A snail, its feelers up: its foot along the sand, its neck up at its front, its coiled shell on its back. */
export function snail(random: Random): Figure {
    const shape = SHAPES.snail;
    const wide = drawCount(random, shape.shell);
    const shell = spiralShell(random, wide);
    const foot = drawCount(random, shape.foot);
    const neck = drawCount(random, shape.neck);
    const feelers = drawCount(random, shape.feelers);
    const tail = drawCount(random, shape.tail);
    // Its foot's rows end on row 0, its neck over its front, its shell from column 2 on its foot
    const length = 2 + wide + tail;
    const body = ring(
        painted(
            new Map(),
            [0, -foot - neck + 1, length - 1, 0],
            (x, y) => y > -foot || x < 2,
            () => 'b'
        )
    );
    const high = Math.max(...[...shell.keys()].map((key) => where(key)[1])) + 1;
    const sheet = over(body, moved(shell, 2, -foot - high + 1));
    // Two feelers up from its neck, leaning forward, each tipped with an eye
    const from = -foot - neck;
    for (let i = 0; i <= feelers; i++) {
        const tip = i === feelers ? 'o' : 'b';
        sheet.set(spot(-Math.floor((i + 1) / 2), from - i), tip);
        sheet.set(spot(1, from - i), tip);
    }
    return {
        poses: framed([sheet]),
        dyes: [
            {
                hues: [[32, 116]],
                tones: {
                    o: { l: 0.28, c: 0.042, turn: -7 },
                    s: { l: 0.7, c: 0.126 },
                    l: { l: 0.88, c: 0.096, turn: 11 }
                }
            },
            { hues: [[60, 117]], tones: { b: { l: 0.8, c: 0.029 } } }
        ],
        facing: 'left'
    };
}

/** A hermit crab peeking out of its shell, carrying it, then gone into it, the shell down on the sand: its claw at
 * the front, its eyes on stalks over it, its legs under. */
export function hermit(random: Random): Figure {
    const shape = SHAPES.hermit;
    const wide = drawCount(random, shape.shell);
    const shell = spiralShell(random, wide);
    const claw = drawCount(random, shape.claw);
    const pincer = drawCount(random, shape.pincer);
    const stalk = drawCount(random, shape.stalk);
    const high = Math.max(...[...shell.keys()].map((key) => where(key)[1])) + 1;
    // Out: the shell carried a row over the sand, from column `claw` + 2; its claw before it, low, its arm on row -2
    // under the shell; its legs on row 0
    const at = claw + 2;
    const carried = moved(shell, at, -high);
    const top = -1 - pincer;
    const front = ring(
        painted(
            new Map(),
            [1, top, at, -2],
            (x, y) => x <= claw || y === -2,
            (x, y) => (x === 1 && y === top ? 'l' : 'r')
        )
    );
    const out = over(front, carried);
    // Its eyes on their stalks over the claw
    const eye = 1 + drawUpTo(random, claw - 1);
    for (let i = 1; i <= stalk; i++) out.set(spot(eye, top - 1 - i), 'o');
    out.set(spot(eye, top - 2 - stalk), 'k');
    out.set(spot(eye - 1, top - 2 - stalk), 'w');
    for (let x = 1; x <= at + 1; x += 2) out.set(spot(x, 0), 'o');
    // In: the shell alone, dropped a row onto the sand, in the same columns
    const gone = moved(shell, at, 1 - high);
    return {
        poses: framed([out, gone]),
        dyes: [
            {
                hues: [
                    [-25, 25],
                    [44, 94],
                    [163, 213]
                ],
                tones: {
                    o: { l: 0.29, c: 0.054, turn: -7 },
                    s: { l: 0.79, c: 0.096 },
                    l: { l: 0.95, c: 0.046, turn: 5 }
                }
            },
            { hues: [[9, 88]], tones: { r: { l: 0.69, c: 0.177 } } }
        ],
        fixed: { w: '#ffffff', k: '#111111' },
        facing: 'left'
    };
}

/** Where a crab's middle lies, between columns -1 and 0: it is drawn on its left and mirrored. */
const MIDDLE = -0.5;

/** A crab's sizes as drawn: its body's, its claws', its legs', its stalks', how high it lifts its claws and how wide it
 * opens its pincers when it stops, how far its shine reaches along its back, and the pixels of its back spotted. */
interface CrabSizes {
    half: number;
    rows: number;
    claw: number;
    legs: number;
    stalk: number;
    lift: number;
    reach: number;
    shine: number;
    spots: ReadonlySet<string>;
}

/** A crab, from the front, drawn on its left and mirrored: its body, a claw at its side, raised its `lift` and open
 * its `reach` if it stops, its eyes on stalks, its legs leaning out, or in if `stepped`. */
function crabHalf(sizes: CrabSizes, stops: boolean, stepped: boolean): Sheet {
    const { half, rows, claw, legs, stalk, shine, spots } = sizes;
    // Its body, its top and bottom rows a column in, lit along its back and where it is spotted
    const body = painted(
        new Map(),
        [-half, 0, -1, rows - 1],
        (x, y) => x >= -half + (y === 0 || y === rows - 1 ? 1 : 0),
        (x, y) => ((y === 0 && x >= -shine) || spots.has(spot(x, y)) ? 'l' : 'r')
    );
    // The claw beside it, a column out, its arm across to the body; its pincer's two points over it
    const right = -half - 2;
    const left = right - claw + 1;
    const top = stops ? -sizes.lift : 0;
    painted(
        body,
        [left, top, right, top + 1],
        () => true,
        (x, y) => (x === left && y === top ? 'l' : 'r')
    );
    for (let y = top + 1; y <= 1; y++) body.set(spot(-half - 1, y), 'r');
    const reach = stops ? sizes.reach : 1;
    for (let i = 1; i <= reach; i++) {
        body.set(spot(left, top - i), 'r');
        body.set(spot(right, top - i), 'r');
    }
    const sheet = ring(mirrored(body, MIDDLE));
    // An open pincer shows the water between its points
    if (stops)
        for (let i = 1; i <= reach; i++)
            for (let x = left + 1; x < right; x++) {
                sheet.delete(spot(x, top - i));
                sheet.delete(spot(2 * MIDDLE - x, top - i));
            }
    const details: Sheet = new Map();
    // Eyes on stalks over the body's outline, on row -1, its third column from the middle: a column further out, an
    // eye would touch a raised claw
    const at = -3;
    for (let i = 1; i <= stalk; i++) details.set(spot(at, -1 - i), 'o');
    details.set(spot(at, -2 - stalk), 'w');
    details.set(spot(at + 1, -2 - stalk), 'k');
    details.set(spot(at - 1, -2 - stalk), 'o');
    // Its legs from under it out past its side, two pixels each, leaning out, or in a step later
    for (let i = 0; i < legs; i++) {
        const x = -half + 3 - 2 * i;
        details.set(spot(stepped ? x - 1 : x, rows + 1), 'o');
        details.set(spot(stepped ? x : x - 1, rows + 2), 'o');
    }
    return over(sheet, mirrored(details, MIDDLE));
}

/** A crab, from the front: its legs one way, then the other, and its claws up and open when it stops. */
export function crab(random: Random): Figure {
    const shape = SHAPES.crab;
    const half = drawCount(random, shape.half);
    const rows = drawCount(random, shape.rows);
    const claw = drawCount(random, shape.claw);
    const legs = drawCount(random, shape.legs);
    const stalk = drawCount(random, shape.stalk);
    // Its claws up and its pincers open no higher together than CLAWS_UP
    const lift = drawCount(random, shape.lift);
    const reach = Math.min(drawCount(random, shape.reach), CLAWS_UP - lift);
    const shine = drawCount(random, shape.shine);
    // Its back's spots, under its top row, each by its share of them, the same in every pose
    const share = within(random, shape.spots);
    const spots = new Set<string>();
    for (let y = 1; y < rows; y++) for (let x = -half; x <= -1; x++) if (random() < share) spots.add(spot(x, y));
    const sizes: CrabSizes = { half, rows, claw, legs, stalk, lift, reach, shine, spots };
    return {
        poses: framed([crabHalf(sizes, false, false), crabHalf(sizes, false, true), crabHalf(sizes, true, false)]),
        dyes: [
            {
                hues: [
                    [9, 88],
                    [233, 283]
                ],
                tones: { o: { l: 0.3, c: 0.089 }, r: { l: 0.69, c: 0.165 }, l: { l: 0.83, c: 0.098 } }
            }
        ],
        fixed: { w: '#ffffff', k: '#111111' },
        facing: 'front'
    };
}

/** A seahorse, its tail curled, facing right: its crowned head, its snout out, its neck, its belly bulging forward,
 * its fin at its back, its tail down and curled forward at its end. */
export function seahorse(random: Random): Figure {
    const shape = SHAPES.seahorse;
    const head = within(random, shape.head);
    const snout = drawCount(random, shape.snout);
    const belly = within(random, shape.belly);
    const deep = within(random, shape.deep);
    const tail = drawCount(random, shape.tail);
    const curl = within(random, shape.curl);
    // Its head round 0, 2, its crown a pixel over it, its snout out level with its eye
    const sheet = painted(
        new Map(),
        [-2, 0, 2, 4],
        (x, y) => (x / head) ** 2 + ((y - 2) / SEAHORSE_HEAD) ** 2 <= 1,
        () => 'y'
    );
    sheet.set(spot(0, -1), 'y');
    for (let x = 2; x <= 1 + snout; x++) sheet.set(spot(x, 3), 'y');
    // Its neck, then its belly bulging forward
    for (const x of [0, 1]) sheet.set(spot(x, 4), 'y');
    const middle = 5 + deep;
    painted(
        sheet,
        [-3, 5, 4, Math.ceil(middle + deep)],
        (x, y) => ((x - 1) / belly) ** 2 + ((y - middle) / deep) ** 2 <= 1,
        (x, y) => (x >= 2 && Math.abs(y - middle) < deep / 2 ? 'l' : 'y')
    );
    // Its tail down from under its belly, a pixel wide, then curled forward and up round its end
    const from = Math.max(...[...sheet.keys()].map((key) => where(key)[1])) + 1;
    const end = from + tail - 1;
    for (let y = from; y <= end; y++) sheet.set(spot(1, y), 'y');
    for (let angle = Math.PI; angle >= -0.6; angle -= 0.1)
        sheet.set(spot(Math.round(1 + curl + curl * Math.cos(angle)), Math.round(end + curl * Math.sin(angle))), 'y');
    const outlined = ring(sheet);
    // Its eye, and its fin at its back, outside its outline
    outlined.set(spot(0, 1), 'k');
    const fin = Math.round(middle);
    const back = Math.min(
        ...[...outlined.keys()]
            .map(where)
            .filter(([, y]) => y === fin)
            .map(([x]) => x)
    );
    for (const dy of [-1, 0, 1]) outlined.set(spot(back - 1, fin + dy), 'f');
    return {
        poses: framed([outlined]),
        dyes: [
            {
                hues: [
                    [30, 104],
                    [332, 382]
                ],
                tones: {
                    o: { l: 0.34, c: 0.09, turn: -11 },
                    y: { l: 0.75, c: 0.152 },
                    l: { l: 0.88, c: 0.099, turn: 6 },
                    k: { l: 0.17, c: 0.035, turn: -12 },
                    f: { l: 0.83, c: 0.114, turn: 5 }
                }
            }
        ],
        facing: 'right'
    };
}

/** A shrimp's sizes as drawn, its angles in radians. */
interface ShrimpSizes {
    head: number;
    tail: number;
    length: number;
    bend: number;
    segments: number;
    fan: number;
}

/** A shrimp's body, its head round 0, 0 and its spine out to the right, the head end lifted by `lift` (radians):
 * round and straight over its head and chest, then bent down by `bend` and thinning to its tail, its fan at the end;
 * a pale back on every other segment, a darker belly, a line between segments and a cap over its head; its outline
 * comes after. */
function shrimpBody({ head, tail, length, bend, segments, fan }: ShrimpSizes, lift: number): Sheet {
    const { fore, bends, points } = SHRIMP_BODY;
    const spine: { x: number; y: number; radius: number; along: number; heading: number }[] = [];
    let [x, y, heading] = [0, 0, lift];
    for (let i = 0; i <= points; i++) {
        const along = i / points;
        if (along > bends) heading = lift - (bend * (along - bends)) / (1 - bends);
        const radius = along < fore ? head : head + ((tail - head) * (along - fore)) / (1 - fore);
        spine.push({ x, y, radius, along, heading });
        x += (length / points) * Math.cos(heading);
        y -= (length / points) * Math.sin(heading);
    }
    // Each pixel lit by the point of the spine it lies closest to, for that point's thickness; keyed by number here,
    // this runs for each lift tried
    const nearest = new Map<number, { px: number; py: number; share: number; point: (typeof spine)[number] }>();
    for (const point of spine)
        for (let py = Math.floor(point.y - point.radius); py <= Math.ceil(point.y + point.radius); py++)
            for (let px = Math.floor(point.x - point.radius); px <= Math.ceil(point.x + point.radius); px++) {
                const share = Math.sqrt((px - point.x) ** 2 + (py - point.y) ** 2) / point.radius;
                if (share > 1) continue;
                const held = nearest.get(py * 1000 + px);
                if (!held || share < held.share) nearest.set(py * 1000 + px, { px, py, share, point });
            }
    const body: Sheet = new Map();
    for (const { px, py, point } of nearest.values()) {
        const key = spot(px, py);
        // From its back, -1, to its belly, 1; and which segment of its tail, counted from its chest
        const across =
            ((px - point.x) * Math.sin(point.heading) + (py - point.y) * Math.cos(point.heading)) / point.radius;
        const segment = ((point.along - fore) / (1 - fore)) * segments;
        const tailward = point.along > fore;
        if (across > SHRIMP_BODY.belly) body.set(key, 'd');
        else if (tailward && segment % 1 < SHRIMP_BODY.line) body.set(key, 'q');
        else if (across < SHRIMP_BODY.back && (!tailward || Math.floor(segment) % 2 === 0)) body.set(key, 'L');
        else body.set(key, 'r');
    }
    // Its fan, wider each row out from its tail's end, banded at its edges
    const end = spine.at(-1)!;
    const [ux, uy, vx, vy] = [
        Math.cos(end.heading),
        -Math.sin(end.heading),
        Math.sin(end.heading),
        Math.cos(end.heading)
    ];
    for (let out = 0; out < fan; out++)
        for (let side = -out - 1; side <= out + 1; side++) {
            if (out === 0 && Math.abs(side) > 1) continue;
            const key = spot(
                Math.round(end.x + ux * (end.radius + out) + vx * side * SHRIMP_BODY.fan),
                Math.round(end.y + uy * (end.radius + out) + vy * side * SHRIMP_BODY.fan)
            );
            if (!body.has(key)) body.set(key, Math.abs(side) === out + 1 ? 'q' : 'L');
        }
    // Its cap, over the top of its head
    for (let cap = SHRIMP_BODY.cap[0]; cap <= SHRIMP_BODY.cap[1]; cap++) body.set(spot(cap, Math.round(-head)), 'r');
    return body;
}

/** The lowest row a sheet draws in each of its columns. */
function bottoms(sheet: Sheet): Map<number, number> {
    const out = new Map<number, number>();
    for (const key of sheet.keys()) {
        const [x, y] = where(key);
        out.set(x, Math.max(y, out.get(x) ?? y));
    }
    return out;
}

/** A walking shrimp's body as drawn, the lowest row it draws in each column, and its belly's under its head. */
interface Standing {
    body: Sheet;
    bottom: Map<number, number>;
    belly: number;
}

/** A walking shrimp's body, its head end lifted the least of `HEAD_LIFT`'s steps that keeps all of its body and tail
 * no lower than its belly under its head, found by halves: a shrimp lifted more clears too. Tried without its outline,
 * which lowers each column by a row alike. Should no step clear, it is lifted `most`. */
function standing(sizes: ShrimpSizes): Standing {
    const liftedBy = (step: number) => {
        const body = shrimpBody(sizes, (step * HEAD_LIFT.step * Math.PI) / 180);
        return { body, bottom: bottoms(body) };
    };
    const level = liftedBy(0);
    // Its belly's lowest under its head, which a lift leaves where it is
    const belly = Math.max(level.bottom.get(-1)!, level.bottom.get(1)!);
    const clear = ({ bottom }: { bottom: Map<number, number> }) => Math.max(...bottom.values()) <= belly;
    if (clear(level)) return { ...level, belly };
    let [low, high] = [0, HEAD_LIFT.most / HEAD_LIFT.step];
    let best = liftedBy(high);
    while (high - low > 1) {
        const middle = Math.floor((low + high) / 2);
        const tried = liftedBy(middle);
        if (clear(tried)) [high, best] = [middle, tried];
        else low = middle;
    }
    return { ...best, belly };
}

/** A shrimp, its head on the left, cute rather than true: a thick body in segments, a dark eye, two long feelers
 * arched back over its head, a fan at its tail. Long or a little curled, it walks: its legs under its head, its feet
 * the lowest row, its head end lifted just enough to keep its tail no lower than its belly. Curled up, it rests where
 * it lies, without legs, its feelers swept forward. */
export function shrimp(random: Random): Figure {
    const shape = SHAPES.shrimp;
    const { way } = drawWeighted(
        random,
        keysOf(SHRIMP).map((name) => ({ way: name, weight: SHRIMP[name] }))
    );
    const curl = way === 'long' ? 0 : way === 'curled' ? 1 : within(random, shape.bent);
    const head = within(random, shape.head);
    const sizes: ShrimpSizes = {
        head,
        tail: within(random, shape.tail),
        length: within(random, shape.length) + curl * within(random, shape.longer),
        bend: (curl * within(random, shape.bend) * Math.PI) / 180,
        segments: drawCount(random, shape.segments),
        fan: drawCount(random, shape.fan)
    };
    const walks = way !== 'curled';
    const legs = drawCount(random, way === 'bent' ? shape.bentLegs : shape.legs);
    // Curled up it has no legs: that draw sets how far apart its feelers' far ends lie instead, so a floor draws as
    // many numbers either way
    const [leg, apart] = walks ? [drawCount(random, shape.leg), 0] : [0, drawCount(random, shape.apart)];
    // Its feelers' far end behind its face, arched back over its head; curled up, lower and ahead of it
    const feelers = {
        reach: within(random, shape.reach),
        rise: within(random, walks ? shape.rise : shape.low),
        back: walks ? within(random, shape.back) : -within(random, shape.forward)
    };
    const inner = within(random, shape.inner);
    // Long or curled up, it draws a little curled one's bend too, unused, last, so every shrimp takes as many draws and
    // each is drawn as it was
    if (way !== 'bent') within(random, shape.bent);
    const stand = walks ? standing(sizes) : undefined;
    const sheet = ring(stand?.body ?? shrimpBody(sizes, 0));
    // Its eye, its top lighter
    const eye = { x: Math.round(-head * SHRIMP_BODY.eye.ahead), y: Math.round(-head * SHRIMP_BODY.eye.up) };
    sheet.set(spot(eye.x, eye.y), 'K');
    sheet.set(spot(eye.x, eye.y + 1), 'k');
    // Its feelers from its face, out forward and up, then on to their far end; the inner one shorter, darker, so one
    // of them shows on either theme's water, its far end a row higher. Curled up, the inner one runs straight from
    // under its eye to `apart` rows under the outer one's far end, so the two spread and never run together as one
    // beak. Its head's front and top lie as far from its middle
    const rim = Math.round(-head);
    const outer = {
        from: { x: rim, y: eye.y },
        pull: { x: rim - feelers.reach, y: rim - feelers.rise },
        to: { x: rim + feelers.back, y: rim - feelers.rise }
    };
    const under = { from: { x: rim, y: eye.y + 1 }, to: { x: outer.to.x, y: outer.to.y + apart } };
    const { behind, higher } = SHRIMP_BODY.inner;
    for (const [{ from, pull, to }, letter] of [
        [outer, 'a'],
        [
            walks
                ? {
                      from: { x: rim + behind, y: eye.y },
                      pull: { x: rim - feelers.reach * inner + behind, y: rim - feelers.rise * inner },
                      to: { x: rim + feelers.back * inner + behind, y: rim - feelers.rise * inner - higher }
                  }
                : { ...under, pull: { x: (under.from.x + under.to.x) / 2, y: (under.from.y + under.to.y) / 2 } },
            'A'
        ]
    ] as const) {
        for (let i = 0; i <= SHRIMP_BODY.steps; i++) {
            const t = i / SHRIMP_BODY.steps;
            const [a, b, c] = [(1 - t) ** 2, 2 * (1 - t) * t, t ** 2];
            const key = spot(
                Math.round(a * from.x + b * pull.x + c * to.x),
                Math.round(a * from.y + b * pull.y + c * to.y)
            );
            if (!sheet.has(key)) sheet.set(key, letter);
        }
    }
    // Its legs every other column from under its eye back, where its belly is lowest, from its outline down `leg` rows
    // to its feet, each foot a pixel back or forward in turn
    const legged = ({ bottom, belly }: Standing, stepped: boolean): Sheet => {
        const pose = new Map(sheet);
        const feet = belly + 1 + leg;
        const { from, apart: every } = SHRIMP_BODY.legs;
        for (const x of Array.from({ length: legs }, (_, i) => from + every * i).filter(
            (at) => bottom.get(at) === belly
        ))
            for (let y = belly + 2; y <= feet; y++) pose.set(spot(y === feet ? x + (stepped ? 1 : -1) : x, y), 'g');
        return pose;
    };
    const poses: [Sheet, ...Sheet[]] = stand ? [legged(stand, false), legged(stand, true)] : [sheet];
    return {
        poses: framed(poses),
        dyes: [
            {
                hues: [
                    [-10, 68],
                    [205, 255]
                ],
                tones: {
                    o: { l: 0.3, c: 0.08, turn: -10 },
                    r: { l: 0.72, c: 0.16 },
                    L: { l: 0.86, c: 0.1, turn: 8 },
                    d: { l: 0.58, c: 0.17, turn: -8 },
                    q: { l: 0.62, c: 0.18, turn: -14 },
                    a: { l: 0.7, c: 0.15 },
                    A: { l: 0.55, c: 0.12, turn: 6 },
                    g: { l: 0.49, c: 0.08, turn: -10 },
                    k: { l: 0.2, c: 0.03, turn: -10 },
                    K: { l: 0.38, c: 0.04, turn: -10 }
                }
            }
        ],
        facing: 'left'
    };
}

/** A bottle's glass, in amber, green or blue: its outline, body, shine and base. */
const GLASS: Dye = {
    hues: [
        [60, 95],
        [131, 181],
        [226, 276]
    ],
    tones: { o: { l: 0.34, c: 0.069 }, g: { l: 0.77, c: 0.098 }, l: { l: 0.96, c: 0.034 }, d: { l: 0.58, c: 0.106 } }
};

/** A message rolled up, tied with a ribbon, five columns wide, in a bottle's glass right of its shine: top first, '.'
 * the glass. One small drawing, as a glyph is, the bottle round it drawn. */
const MESSAGE = ['...pP', '..pP.', '.rr..', '.pP..', 'pP...', 'P....'];

/** How many columns of water lie either side of a bottle's neck, outside its outline; its cork's rim and its shoulder
 * a column further out. */
const NECK_IN = 2;

/** A row of a bottle: what it holds, outline included, `water` columns of water either side. */
function padded(fill: string, water = NECK_IN): string {
    return '.'.repeat(water) + fill + '.'.repeat(water);
}

/** A bottle: its width, its neck and body each of their own length, corked or open, and empty, part full of
 * something, or holding a message. */
export function bottle(random: Random): Figure {
    const shape = SHAPES.bottle;
    const corked = random() < BOTTLE.corked;
    const neck = drawCount(random, shape.neck);
    const body = drawCount(random, shape.body);
    // One draw for what it holds: a message at its low end, part full at its high end
    const holds = random();
    const message = corked && holds < BOTTLE.message;
    // Holding a message, wide enough for it beside its shine
    const wide = drawCount(random, message ? shape.posted : shape.wide);
    const narrow = wide - 2 * NECK_IN;
    // Part full: a row of it at least, never to its shoulder
    const filled = !message && holds > 1 - BOTTLE.full ? drawCount(random, [1, body - 1]) : 0;
    // Its glass, a column of shine down the left; a full part darker
    const inside = Array.from(
        { length: body },
        (_, i) => 'ol' + (i >= body - filled ? 'f' : 'g').repeat(wide - 3) + 'o'
    );
    if (message) {
        const top = drawUpTo(random, body - MESSAGE.length);
        // In the glass right of its shine, centred there, a column over on its right when it cannot be
        const left = 2 + Math.floor((wide - 3 - MESSAGE[0]!.length) / 2);
        MESSAGE.forEach((line, i) => {
            const row = Array.from(inside[top + i]!);
            Array.from(line).forEach((ch, j) => {
                if (ch !== '.') row[left + j] = ch;
            });
            inside[top + i] = row.join('');
        });
    }
    const rows = [
        ...(corked
            ? [
                  padded('o'.repeat(narrow)),
                  padded('o' + 'c'.repeat(narrow) + 'o', NECK_IN - 1),
                  padded('o' + 'C'.repeat(narrow - 2) + 'o'),
                  padded('o' + 'C'.repeat(narrow - 2) + 'o')
              ]
            : []),
        padded('o'.repeat(narrow)),
        ...Array.from({ length: neck }, () => padded('ol' + 'g'.repeat(narrow - 3) + 'o')),
        padded('ol' + 'g'.repeat(narrow - 1) + 'o', NECK_IN - 1),
        ...inside,
        'o' + 'd'.repeat(wide - 2) + 'o',
        padded('o'.repeat(wide - 2), 1)
    ];
    const dyes: [Dye, ...Dye[]] = [GLASS];
    if (message) dyes.push({ hues: [[0, 360]], tones: { r: { l: 0.55, c: 0.165 } } });
    if (filled) dyes.push({ hues: [[0, 360]], tones: { f: { l: 0.6, c: 0.12 } } });
    return {
        poses: [rows],
        dyes,
        fixed: {
            ...(corked ? { c: '#c08a4a', C: '#7a4e22' } : {}),
            ...(message ? { p: '#f6ecd2', P: '#d8c69c' } : {})
        },
        facing: 'front',
        // Up to a third of it under the sand
        sinks: Math.floor(rows.length * SINKS.bottle)
    };
}

/** A chest's gold: its bands, their shade, its lock, and the glints inside it open. */
const GOLD = { g: '#e2b84a', G: '#9a7426', k: '#f6e08a', i: '#2a1a10' } as const;

/** A treasure chest, shut, then its lid lifted on the gold inside: its width, its planks, its bands where they fall
 * and its lock all drawn. Rare, by a wreck (src/tank/seabed/scenes.ts). */
export function chest(random: Random): Figure {
    const shape = SHAPES.chest;
    const wide = 2 * drawCount(random, shape.half);
    const body = drawCount(random, shape.body);
    const band = drawCount(random, shape.band);
    const mid = wide / 2;
    // A plank's seam every second or third row, from a row drawn
    const seam = drawCount(random, shape.seam);
    const from = drawUpTo(random, seam - 1);
    // Its lock's half width and its rows, its hasp the first; a second band further in, where it stays clear of it
    const lock = drawCount(random, shape.lock);
    const hasp = drawCount(random, shape.hasp);
    const inner = band + drawCount(random, shape.apart);
    const bands = drawCount(random, shape.bands) > 1 && inner < mid - lock - 1 ? [band, inner] : [band];
    const across = (y: number, fill: string, metal: string) =>
        Array.from({ length: wide }, (_, x) => {
            if (x === 0 || x === wide - 1) return 'o';
            if (bands.some((at) => x === at || x === wide - 1 - at)) return 'g';
            if (metal && x >= mid - lock && x < mid + lock) return metal;
            return (y + from) % seam === 0 ? 'W' : fill;
        }).join('');
    const lid = ['.' + 'o'.repeat(wide - 2) + '.', across(1, 'w', ''), across(2, 'w', ''), 'o'.repeat(wide)];
    const box = Array.from({ length: body }, (_, y) => across(y, 'w', y === 0 ? 'k' : y < hasp ? 'G' : ''));
    const foot = 'o'.repeat(wide);
    const inside = (y: number) =>
        'o' + Array.from({ length: wide - 2 }, (_, x) => ((x + y) % 3 === 0 ? 'k' : 'i')).join('') + 'o';
    return {
        poses: [
            ['.'.repeat(wide), '.'.repeat(wide), ...lid, ...box, foot],
            [...lid, inside(0), inside(1), ...box, foot]
        ],
        dyes: [
            { hues: [[18, 42]], tones: { o: { l: 0.25, c: 0.05 }, w: { l: 0.5, c: 0.09 }, W: { l: 0.38, c: 0.07 } } }
        ],
        fixed: GOLD,
        facing: 'front',
        // Up to half its box under the sand
        sinks: Math.floor(body / 2)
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
