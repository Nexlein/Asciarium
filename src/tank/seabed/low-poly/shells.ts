// The seabed's shells in low poly (docs/adr/0076-low-poly-on-the-seabed.md): a coil and a spire, on a back or on the
// sand, a clam, a scallop, a cockle, a sea urchin, and pebbles, each drawn from rules and ranges
// (docs/adr/0030-the-decor-is-generated-from-rules.md). Pure: no page.
import { cap, facesOf, limb, mesh, near, placeAt, quad, ring, roundAt } from '../../low-poly/solids.ts';
import type { Point } from '../../low-poly/solids.ts';
import type { Place } from '../../world/geometry.ts';
import { drawCount, within } from '../../world/chance.ts';
import type { Random, Range } from '../../world/chance.ts';
import { framed, stone } from './model.ts';
import type { Faces, Model } from './model.ts';
import type { Tint } from '../../low-poly/tints.ts';

/** A shell coiled in one plane: how many turns, in how many stretches each; how fast it closes on its middle, how thick
 * its tube is at its mouth and how much of that it loses on the way in. */
const COIL = { turns: [1.5, 1.9], each: 7, closes: 0.9, thick: 0.36, thins: 0.72 } as const;

/** A coiled shell round this middle, `across` from it to its edge, its mouth at `from` radians, coiled one `way` or the
 * other, over a dome that fills it. */
export function coil(
    random: Random,
    [x, y]: Place,
    { across, from, way }: { across: number; from: number; way: 1 | -1 }
): Point[][] {
    const turns = within(random, COIL.turns);
    const count = Math.round(turns * COIL.each);
    const shares = Array.from({ length: count + 1 }, (_, at) => at / count);
    const line = shares.map((share) => {
        const angle = from + way * share * turns * 2 * Math.PI;
        const far = across * (1 - share) ** COIL.closes * 0.7;
        return placeAt([x, y], angle, far);
    });
    const widths = shares.map((share) => Math.max(0.6, across * COIL.thick * (1 - share * COIL.thins)));
    const dome = cap(ring(random, [x, y, 0], { across: across * 0.86, sides: 8 }), [x, y, 4]);
    return [...dome, ...limb(line, widths, 1.05)];
}

/** A shell wound round an axis: its whorls, each narrower than the one before by `thins`, and how far they slant. */
const SPIRE = { whorls: [4, 5], thins: [0.66, 0.74], slant: 0.16 } as const;

/** Where a point lies along a shell's axis and across it. */
type Along = (along: number, across: number, out?: number) => Point;

/** A shell's axis from this point, `tilt` radians round from pointing right. */
const axisOf = ([x, y]: Place, tilt: number): Along => {
    const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
    return (along, across, out = 0) => [x + cos * along - sin * across, y + sin * along + cos * across, out];
};

/** A spire from the middle of its mouth to its tip, `long`, `wide` either side at its first whorl, which bulge. */
export function spire(
    random: Random,
    middle: Place,
    { long, wide, tilt }: { long: number; wide: number; tilt: number }
): Point[][] {
    const at = axisOf(middle, tilt);
    const count = drawCount(random, SPIRE.whorls);
    const thins = within(random, SPIRE.thins);
    const shares = Array.from({ length: count }, (_, whorl) => thins ** (whorl * 0.8));
    const whole = shares.reduce((sum, share) => sum + share);
    let from = 0;
    let half = wide;
    return shares.flatMap((share, whorl) => {
        const span = (long * share) / whole;
        const [start, bulge, end] = [from, from + span * 0.42, from + span];
        const next = whorl === count - 1 ? 0 : half * thins;
        const [first, last, slant] = [half * 0.78, Math.max(next * 0.78, 0.1), half * SPIRE.slant];
        const edge = (side: 1 | -1) =>
            [
                at(start + side * slant, side * first),
                at(bulge + side * slant, side * half),
                at(end + side * slant * 0.6, side * last)
            ] as const;
        const ridge = [at(start, 0, half * 0.6), at(bulge, 0, half * 1.05), at(end, 0, next * 0.6)] as const;
        const sides = [edge(-1), edge(1)];
        from = end;
        half = next;
        return sides.flatMap((side) =>
            quad(side[0], side[1], ridge[1], ridge[0]).concat(quad(side[1], side[2], ridge[2], ridge[1]))
        );
    });
}

/** A spiral shell on the sand: how long, how wide, how far its tip rises; how much of it the sand may cover. */
const SPIRAL = { long: [15, 19], wide: [5.6, 6.8], tilt: [0.05, 0.3], sinks: 0.3 } as const;
/** The lip round its mouth, across its axis, and the dark inside it, that much smaller. */
const LIP = [
    [-0.5, -0.7],
    [0.1, -0.86],
    [0.5, -0.3],
    [0.56, 0.4],
    [0.2, 0.96],
    [-0.3, 0.9],
    [-0.62, 0.1]
] as const;
const LIP_IN = 0.6;

/** A spiral shell lying on the sand, its mouth at its left. */
export function spiral(random: Random): Model {
    const wide = within(random, SPIRAL.wide);
    const tilt = -within(random, SPIRAL.tilt);
    const at = axisOf([0, 0], tilt);
    const mouth = (size: number) => [LIP.map(([along, across]) => at(along * wide * size, across * wide * size))];
    const whorls = spire(random, [0, 0], { long: within(random, SPIRAL.long), wide, tilt });
    return framed(
        [[...facesOf('shell', whorls), ...facesOf('lip', mouth(1)), ...facesOf('deep', mouth(LIP_IN))]],
        'left',
        { sinks: SPIRAL.sinks }
    );
}

/** How much of a fan's reach each of its ribs has; how far out it goes between two, a share of its reach. */
const FAN = { uneven: [0.9, 1], between: 0.92 } as const;

/** A fan of ribs from its hinge, `across` long at most, `spread` radians either side of upright, each folded along its
 * middle, `rise` out of it. */
export function fan(
    random: Random,
    hinge: Place,
    { across, spread, ribs, rise }: { across: number; spread: number; ribs: number; rise: number }
): Point[][] {
    const at = (angle: number, far: number, out = 0) => roundAt(hinge, angle - Math.PI / 2, far, out);
    const wide = (2 * spread) / ribs;
    const reach = Array.from({ length: ribs }, () => across * within(random, FAN.uneven));
    // Between two ribs, the fan goes nearly as far as the shorter
    const between = (rib: number) =>
        at(-spread + rib * wide, FAN.between * Math.min(...reach.slice(rib && rib - 1, rib + 1)));
    const root = at(0, 0);
    return reach.flatMap((far, rib) => {
        const crest = at(-spread + (rib + 0.5) * wide, far, rise);
        return [
            [root, between(rib), crest],
            [root, crest, between(rib + 1)]
        ];
    });
}

/** What a scallop and a cockle are drawn from: how far the fan reaches, how far it opens either side, in radians, its
 * ribs, how far out they come; its two ears, half as wide and as high as this; how far it leans, in radians; how much
 * of it the sand may cover. */
interface Fanned {
    across: Range;
    spread: Range;
    ribs: Range;
    rise: Range;
    ears: { half: Range; high: Range };
    lean: Range;
    sinks: number;
}

/** A shell fanned to its hinge, two ears under it, in these tints. */
function fanned(random: Random, shape: Fanned, tints: { ears: Tint; ribs: Tint }): Model {
    const [half, high] = [within(random, shape.ears.half), within(random, shape.ears.high)];
    const ears = [-1, 1].map((side): Point[] => [
        [side * half, 0, 0],
        [0, -high, 1.6],
        [0, 0.2, 0]
    ]);
    const ribs = fan(random, [0, -high * 0.25], {
        across: within(random, shape.across),
        spread: within(random, shape.spread),
        ribs: drawCount(random, shape.ribs),
        rise: within(random, shape.rise)
    });
    return framed([[...facesOf(tints.ears, ears), ...facesOf(tints.ribs, ribs)]], 'front', {
        lean: within(random, shape.lean),
        sinks: shape.sinks
    });
}

const SCALLOP: Fanned = {
    across: [15, 18.4],
    spread: [0.8, 1.08],
    ribs: [4, 7],
    rise: [2, 3.2],
    ears: { half: [5.5, 8], high: [3.4, 5] },
    lean: [-0.22, 0.22],
    sinks: 0.25
};

/** A scallop, its ribs fanned to its hinge. */
export const scallop = (random: Random): Model => fanned(random, SCALLOP, { ears: 'under', ribs: 'body' });

/** A cockle: lower and wider. */
const COCKLE: Fanned = {
    across: [10.2, 12.8],
    spread: [1.05, 1.4],
    ribs: [3, 6],
    rise: [1.8, 3],
    ears: { half: [2.6, 4.6], high: [2.8, 4.4] },
    lean: [-0.3, 0.3],
    sinks: 0.35
};

/** A cockle, its ribs up, in a shell's own colour. */
export const cockle = (random: Random): Model => fanned(random, COCKLE, { ears: 'shell', ribs: 'shell' });

/** A clam: half its width, its ribs, how far each comes out and how deep it is, how high its lower shell is and its top
 * one, how narrow that one's back is, a share of its width, how round, and how far off its middle it is highest, shares
 * too; how far it opens; its pearl; how large it is, beside all this, and how far it leans, in radians. */
const CLAM = {
    half: [11, 13],
    ribs: [4, 7],
    fold: { out: [1, 2.4], deep: [1.4, 2.8] },
    low: [5, 7],
    high: [6.5, 9],
    back: { narrow: [0.34, 0.56], round: [0.15, 0.42], aside: [-0.3, 0.3] },
    gape: [4.5, 6],
    pearl: { across: [1.8, 2.7], aside: [-3, 3] },
    size: [0.75, 1.15],
    lean: [-0.1, 0.1]
} as const;

/** A shell from its lip to where its ribs meet. */
const shellFrom = (lip: readonly Point[], back: (x: number) => Point) =>
    lip.slice(1).flatMap((to, at) => quad(lip[at]!, to, back(to[0]), back(lip[at]![0])));

/** A clam, shut, then open on its pearl: its two shells ribbed, their edges a zigzag that meets. */
export function clam(random: Random): Model {
    const [half, high, gape] = [within(random, CLAM.half), within(random, CLAM.high), within(random, CLAM.gape)];
    const low = within(random, CLAM.low);
    const [out, deep] = [within(random, CLAM.fold.out), within(random, CLAM.fold.deep)];
    const [narrow, round, aside] = [
        within(random, CLAM.back.narrow),
        within(random, CLAM.back.round),
        within(random, CLAM.back.aside)
    ];
    const folds = 2 * drawCount(random, CLAM.ribs);
    const lip = (lift: number) =>
        Array.from({ length: folds + 1 }, (_, at): Point => {
            const isOut = at % 2 === 1;
            return [-half + (2 * half * at) / folds, -low - lift + (isOut ? 0.7 : -0.3) * deep, isOut ? out : 0];
        });
    const lower = shellFrom(lip(0), (x) => [x * 0.62, 0, 0]);
    const upper = (lift: number) =>
        shellFrom(lip(lift), (x) => [
            (x + aside * half) * narrow,
            -low - lift - high * (1 - Math.abs(x / half - aside) * round),
            1.4
        ]);
    const pearl: Place = [within(random, CLAM.pearl.aside), -low - 1.4];
    const inside: Faces = [
        ...facesOf('deep', [
            [
                [-half * 0.75, -low + deep, 0],
                [half * 0.75, -low + deep, 0],
                [half - 2, -low - gape - 1, 0],
                [-half + 2, -low - gape - 1, 0]
            ]
        ]),
        ...facesOf(
            'pearl',
            stone(random, pearl, { across: within(random, CLAM.pearl.across), out: 2.2, sides: 6, stray: 0.05 })
        )
    ];
    const pose = (lift: number) => facesOf('body', [...lower, ...upper(lift)]);
    return framed([pose(0), [...inside, ...pose(gape)]], 'front', {
        size: within(random, CLAM.size),
        lean: within(random, CLAM.lean)
    });
}

/** A sea urchin: how wide its body is, how far off its two tops may be; its spines, how many, how long, how far each is
 * off its place, a share of the way to the next, how thick at their foot, in radians. */
const URCHIN = {
    across: [6.6, 8],
    top: 0.5,
    spines: { count: [9, 12], long: [4.6, 7.4], aside: [-0.35, 0.35], thick: 0.13 }
} as const;

/** A sea urchin, its spines out all round its top. */
export function urchin(random: Random): Model {
    const across = within(random, URCHIN.across);
    const { count, long, aside, thick } = URCHIN.spines;
    const spines = drawCount(random, count);
    const last = spines - 1;
    const middle = -3;
    const at = (angle: number, far: number, out: number): Point => [
        Math.cos(angle) * far,
        middle + Math.sin(angle) * far * 0.92,
        out
    ];
    const needles = Array.from({ length: spines }, (_, spine) => {
        // The first and the last stray up alone: off the sand
        const place = last - Math.abs(last - Math.abs(spine + within(random, aside)));
        const angle = Math.PI + 0.05 + ((Math.PI - 0.1) * place) / last;
        const [tip, ridge] = [at(angle, across + within(random, long), 0), at(angle, across, 1.2)];
        return [-thick, thick].map((round) => [at(angle + round, across * 0.8, 0), ridge, tip]);
    }).flat();
    const outline = [
        [-1, 0],
        [-0.86, -0.48],
        [-0.42, -0.82],
        [0.2, -0.88],
        [0.74, -0.62],
        [1, 0]
    ].map(([x, y]): Point => [x! * across, middle + y! * across, 0]);
    const body = mesh(
        [...outline, [across * 0.7, 0, 0], [-across * 0.7, 0, 0]],
        [
            near(random, [-across * 0.3, middle - across * 0.3, 4], URCHIN.top),
            near(random, [across * 0.35, middle - across * 0.16, 4], URCHIN.top)
        ]
    );
    return framed([[...facesOf('under', needles), ...facesOf('body', body)]], 'front');
}

/** Pebbles: how many, how wide, how high for that, how far off its top may be, where across it each comes out the most,
 * how near one another; how much of them the sand may cover. */
const PEBBLES = {
    count: [1, 3],
    wide: [8, 13],
    high: [0.5, 0.75],
    top: 0.5,
    heart: [0.35, 0.55],
    apart: [0.9, 1.15],
    sinks: 0.3
} as const;

/** One to three pebbles side by side, each cut in its own way. */
export function pebbles(random: Random): Model {
    let from = 0;
    const stones = Array.from({ length: drawCount(random, PEBBLES.count) }, () => {
        const wide = within(random, PEBBLES.wide);
        const high = wide * within(random, PEBBLES.high);
        const at = (across: number, up: number, out = 0): Point => [from + wide * across, -high * up, out];
        const cut = mesh(
            [at(0, 0), at(0.1, 0.6), near(random, at(0.42, 1), PEBBLES.top), at(0.86, 0.62), at(1, 0)],
            [at(within(random, PEBBLES.heart), 0.42, 3)]
        );
        from += wide * within(random, PEBBLES.apart);
        return cut;
    });
    return framed([facesOf('stone', stones.flat())], 'front', { sinks: PEBBLES.sinks });
}
