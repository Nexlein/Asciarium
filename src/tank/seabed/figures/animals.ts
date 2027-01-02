// The creatures of the sand in pixel art, each drawn from its rules, its poses from the same drawn sizes, so one that
// moves stays itself: a snail, a hermit crab, a crab and a seahorse; the shrimp has its own (shrimp.ts). Their low poly
// twins: ../low-poly/animals.ts. Pure: no page.
import { drawCount, drawUpTo, within } from '../../world/chance.ts';
import type { Random, Range } from '../../world/chance.ts';
import type { Figure } from '../pixels.ts';
import { spiralShell } from './shells.ts';
import { spot, where, ring, painted, mirrored, framed, moved, over } from './sheet.ts';
import type { Sheet } from './sheet.ts';

/** The ranges each is drawn within, in pixels unless said: a count is a whole number, each as likely, the ends
 * included; a size or an angle any number between. */
export const SHAPES = {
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
    }
} as const satisfies Record<string, Record<string, Range>>;

/** How many rows over its body a stopped crab's claws and open pincers reach, at most: its lift and its pincers'
 * reach together, so it stays within its size. */
const CLAWS_UP = 4;

/** A seahorse's head's half height, in rows: the same for every seahorse, so the rows its eye and its snout are drawn
 * on always lie in it; its half width is drawn (`head` in SHAPES). */
const SEAHORSE_HEAD = 1.7;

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
