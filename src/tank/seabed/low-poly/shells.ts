// The seabed's shells in low poly (docs/adr/0076-low-poly-on-the-seabed.md): a coil and a spire, on a back or on the
// sand, a clam, a scallop, a cockle, a sea urchin, and pebbles, each drawn from rules and ranges
// (docs/adr/0030-the-decor-is-generated-from-rules.md). Pure: no page.
import { cap, facesOf, limb, mesh, near, quad, ring } from '../../low-poly/solids.ts';
import type { Point } from '../../low-poly/solids.ts';
import { drawCount, within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import { framed } from './model.ts';
import type { Faces, Model } from './model.ts';

/** A shell coiled in one plane: how many turns, in how many stretches each; how fast it closes on its middle, how thick
 * its tube is at its mouth and how much of that it loses on the way in. */
const COIL = { turns: [1.5, 1.9], each: 7, closes: 0.9, thick: 0.36, thins: 0.72 } as const;

/** A coiled shell round this middle, `across` from it to its edge, its mouth at `from` radians, coiled one `way` or the
 * other, over a dome that fills it. */
export function coil(
    random: Random,
    [x, y]: readonly [number, number],
    { across, from, way }: { across: number; from: number; way: 1 | -1 }
): Point[][] {
    const turns = within(random, COIL.turns);
    const count = Math.round(turns * COIL.each);
    const shares = Array.from({ length: count + 1 }, (_, at) => at / count);
    const line = shares.map((share) => {
        const angle = from + way * share * turns * 2 * Math.PI;
        const far = across * (1 - share) ** COIL.closes * 0.7;
        return [x + Math.cos(angle) * far, y + Math.sin(angle) * far] as const;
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
const axisOf = ([x, y]: readonly [number, number], tilt: number): Along => {
    const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
    return (along, across, out = 0) => [x + cos * along - sin * across, y + sin * along + cos * across, out];
};

/** A spire from the middle of its mouth to its tip, `long`, `wide` either side at its first whorl, which bulge. */
export function spire(
    random: Random,
    middle: readonly [number, number],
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
        from = end;
        half = next;
        return [edge(-1), edge(1)].flatMap((side) =>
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

/** A fan of ribs from its hinge, `across` long, `spread` radians either side of upright, each folded along its middle,
 * `rise` out of it. */
function fan(
    [x, y]: readonly [number, number],
    { across, spread, ribs, rise }: { across: number; spread: number; ribs: number; rise: number }
): Point[][] {
    const hinge: Point = [x, y, 0];
    const at = (angle: number, share: number, out: number): Point => [
        x + Math.sin(angle) * across * share,
        y - Math.cos(angle) * across * share,
        out
    ];
    const wide = (2 * spread) / ribs;
    return Array.from({ length: ribs }, (_, rib) => {
        const from = -spread + rib * wide;
        const crest = at(from + wide / 2, 1, rise);
        return [
            [hinge, at(from, 0.92, 0), crest],
            [hinge, crest, at(from + wide, 0.92, 0)]
        ];
    }).flat();
}

/** A shell's two ears under its fan, `half` either side of its middle, `high`. */
const ears = (half: number, high: number): Point[][] =>
    [-1, 1].map((side) => [
        [side * half, 0, 0],
        [0, -high, 1.6],
        [0, 0.2, 0]
    ]);

/** A scallop: its fan, and how much of it the sand may cover. */
const SCALLOP = { across: [15, 18], spread: [0.85, 1.05], ribs: [5, 7], rise: 2.6, sinks: 0.25 } as const;

/** A scallop, its ribs fanned to its hinge, two ears under it. */
export function scallop(random: Random): Model {
    const ribs = fan([0, -0.8], {
        across: within(random, SCALLOP.across),
        spread: within(random, SCALLOP.spread),
        ribs: drawCount(random, SCALLOP.ribs),
        rise: SCALLOP.rise
    });
    return framed([[...facesOf('under', ears(7, 4.2)), ...facesOf('body', ribs)]], 'front', { sinks: SCALLOP.sinks });
}

/** A cockle: a lower, wider fan, in a shell's own colour. */
const COCKLE = { across: [10.5, 12.5], spread: [1.15, 1.35], ribs: [4, 6], rise: 2.4, sinks: 0.35 } as const;

/** A cockle, its ribs up. */
export function cockle(random: Random): Model {
    const ribs = fan([0, -1.2], {
        across: within(random, COCKLE.across),
        spread: within(random, COCKLE.spread),
        ribs: drawCount(random, COCKLE.ribs),
        rise: COCKLE.rise
    });
    return framed([facesOf('shell', [...ears(3.6, 3.6), ...ribs])], 'front', { sinks: COCKLE.sinks });
}

/** A clam: half its width, its ribs, how high its top shell is, how far it opens; its pearl; how large it is,
 * beside all this. */
const CLAM = {
    half: [11, 13],
    ribs: [5, 6],
    high: [7, 9],
    gape: [4.5, 6],
    lip: 6,
    pearl: { across: 2.3, aside: [-2, 2] },
    size: [1, 1.15]
} as const;

/** A shell from its lip to where its ribs meet. */
const shellFrom = (lip: readonly Point[], back: (x: number) => Point) =>
    lip.slice(1).flatMap((to, at) => quad(lip[at]!, to, back(to[0]), back(lip[at]![0])));

/** A clam, shut, then open on its pearl: its two shells ribbed, their edges a zigzag that meets. */
export function clam(random: Random): Model {
    const [half, high, gape] = [within(random, CLAM.half), within(random, CLAM.high), within(random, CLAM.gape)];
    const folds = 2 * drawCount(random, CLAM.ribs);
    const lip = (lift: number) =>
        Array.from({ length: folds + 1 }, (_, at): Point => {
            const isOut = at % 2 === 1;
            return [-half + (2 * half * at) / folds, -CLAM.lip - lift + (isOut ? 1.5 : -0.6), isOut ? 1.6 : 0];
        });
    const lower = shellFrom(lip(0), (x) => [x * 0.62, 0, 0]);
    const upper = (lift: number) =>
        shellFrom(lip(lift), (x) => [x * 0.45, -CLAM.lip - lift - high * (1 - Math.abs(x / half) * 0.28), 1.4]);
    const pearl: Point = [within(random, CLAM.pearl.aside), -CLAM.lip - 1.4, 0];
    const inside: Faces = [
        ...facesOf('deep', [
            [
                [-half + 1, -CLAM.lip, 0],
                [half - 1, -CLAM.lip, 0],
                [half - 2, -CLAM.lip - gape - 1, 0],
                [-half + 2, -CLAM.lip - gape - 1, 0]
            ]
        ]),
        ...facesOf(
            'pearl',
            cap(ring(random, pearl, { across: CLAM.pearl.across, sides: 6, stray: 0.05 }), [
                pearl[0] - 0.4,
                pearl[1] - 0.6,
                2.2
            ])
        )
    ];
    const pose = (lift: number) => facesOf('body', [...lower, ...upper(lift)]);
    return framed([pose(0), [...inside, ...pose(gape)]], 'front', { size: within(random, CLAM.size) });
}

/** A sea urchin: how wide its body is; its spines, how many, how long, how thick at their foot, in radians. */
const URCHIN = { across: [6.6, 8], spines: { count: [9, 12], long: [4.6, 7.4], thick: 0.13 } } as const;

/** A sea urchin, its spines out all round its top. */
export function urchin(random: Random): Model {
    const across = within(random, URCHIN.across);
    const { count, long, thick } = URCHIN.spines;
    const spines = drawCount(random, count);
    const middle = -3;
    const at = (angle: number, far: number, out: number): Point => [
        Math.cos(angle) * far,
        middle + Math.sin(angle) * far * 0.92,
        out
    ];
    const needles = Array.from({ length: spines }, (_, spine) => {
        const angle = Math.PI + 0.05 + ((Math.PI - 0.1) * spine) / (spines - 1);
        const [tip, ridge] = [at(angle, across + within(random, long), 0), at(angle, across, 1.2)];
        return [-thick, thick].map((aside) => [at(angle + aside, across * 0.8, 0), ridge, tip]);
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
            near(random, [-across * 0.3, middle - across * 0.3, 4], 1),
            near(random, [across * 0.35, middle - across * 0.16, 4], 1)
        ]
    );
    return framed([[...facesOf('under', needles), ...facesOf('body', body)]], 'front');
}

/** Pebbles: how many, how wide, how high for that, how near one another; how much of them the sand may cover. */
const PEBBLES = { count: [1, 3], wide: [8, 13], high: [0.5, 0.75], apart: [0.9, 1.15], sinks: 0.3 } as const;

/** One to three pebbles side by side, each cut in its own way. */
export function pebbles(random: Random): Model {
    let from = 0;
    const stones = Array.from({ length: drawCount(random, PEBBLES.count) }, () => {
        const wide = within(random, PEBBLES.wide);
        const high = wide * within(random, PEBBLES.high);
        const at = (across: number, up: number, out = 0): Point => [from + wide * across, -high * up, out];
        const stone = mesh(
            [at(0, 0), at(0.1, 0.6), near(random, at(0.42, 1), 1), at(0.86, 0.62), at(1, 0)],
            [at(within(random, [0.35, 0.55]), 0.42, 3)]
        );
        from += wide * within(random, PEBBLES.apart);
        return stone;
    });
    return framed([facesOf('stone', stones.flat())], 'front', { sinks: PEBBLES.sinks });
}
