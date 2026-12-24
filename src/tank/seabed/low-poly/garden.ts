// What grows on the seabed, in low poly (docs/adr/0076-low-poly-on-the-seabed.md): a starfish, corals that branch, sea
// fans, sponge tubes, sea flowers, a worm and its plume, an anemone, each drawn from rules and ranges
// (docs/adr/0030-the-decor-is-generated-from-rules.md), about as large as its characters are
// (src/tank/seabed/pieces.ts). Pure: no page.
import { cap, facesOf, limb, mesh, near, quad, ring } from '../../low-poly/solids.ts';
import type { Point, Solid } from '../../low-poly/solids.ts';
import { between, drawCount, drawOne, within } from '../../world/chance.ts';
import type { Random, Range } from '../../world/chance.ts';
import { GRID } from '../grid.ts';
import { anglesOf } from '../pieces.ts';
import type { AnemoneShape } from '../pieces.ts';
import { framed } from './model.ts';
import type { Faces, Model } from './model.ts';
import type { Tint } from './tints.ts';

/** A number near what a range gives a thing of this size, its least at 0, its most at 1: up to `STRAY` of it off. */
const bySize = (random: Random, [least, most]: Range, size: number) =>
    (least + (most - least) * size) * within(random, STRAY);
const STRAY = [0.88, 1.12] as const;

/** A knob at a tip: a stone cut in five. */
const knob = (random: Random, [x, y]: readonly [number, number], across: number): Faces =>
    facesOf(
        'tip',
        cap(ring(random, [x, y, 0], { across, sides: 5, turn: random() * Math.PI }), [
            x - across * 0.15,
            y - across * 0.18,
            across * 0.9
        ])
    );

/** A point this `far` from another, at this angle, `out` toward the viewer. */
const roundAt = ([x, y]: readonly [number, number], angle: number, far: number, out = 0): Point => [
    x + Math.cos(angle) * far,
    y + Math.sin(angle) * far,
    out
];

/** A starfish: how far its arms reach and how much they differ, how far its body does between them, as a share; how
 * often it has a sixth. */
const STAR = { reach: [10, 12.5], uneven: [0.9, 1.06], body: [0.38, 0.52], sixth: 0.1 } as const;

/** A starfish seen from above, each arm folded along its middle, turned any way. */
export function starfish(random: Random): Model {
    const arms = random() < STAR.sixth ? 6 : 5;
    const [reach, body, turn] = [within(random, STAR.reach), within(random, STAR.body), random() * Math.PI];
    const wide = (2 * Math.PI) / arms;
    const heart: Point = [0, 0, 3.4];
    const shapes = Array.from({ length: arms }, (_, arm) => {
        const angle = turn + arm * wide;
        const tip = roundAt([0, 0], angle, reach * within(random, STAR.uneven));
        return [
            [heart, roundAt([0, 0], angle - wide / 2, reach * body), tip],
            [heart, tip, roundAt([0, 0], angle + wide / 2, reach * body)]
        ];
    });
    return framed([facesOf('body', shapes.flat())], 'front');
}

/** A coral that branches: how long its trunk is, by size, how thick; how much shorter and thinner each branch is than
 * the one it leaves; how far two part, in radians; how often three leave one; how many times it forks, and the size
 * past which it does once more; its knobs. */
const CORAL = {
    trunk: [13, 24],
    thick: [2.6, 3.4],
    shorter: [0.66, 0.84],
    thinner: 0.72,
    part: [0.32, 0.66],
    three: 0.2,
    forks: 2,
    branchy: 0.55,
    knob: 2.2
} as const;

/** A coral that branches, a knob at each tip. */
export function coral(random: Random, size: number): Model {
    const tips: (readonly [number, number])[] = [];
    const branches: Point[][] = [];
    const grow = (from: readonly [number, number], angle: number, long: number, wide: number, forks: number): void => {
        const to = [from[0] + Math.sin(angle) * long, from[1] - Math.cos(angle) * long] as const;
        // What it bears first, so it lies over their feet
        const ways = forks === 0 ? [] : random() < CORAL.three ? [-1, 0, 1] : [-1, 1];
        for (const way of ways)
            grow(
                to,
                angle * 0.7 + way * within(random, CORAL.part),
                long * within(random, CORAL.shorter),
                wide * CORAL.thinner,
                forks - 1
            );
        branches.push(...limb([from, to], [wide, wide * 0.8]));
        if (forks === 0) tips.push(to);
    };
    grow(
        [0, 0],
        between(random, -0.1, 0.1),
        bySize(random, CORAL.trunk, size),
        within(random, CORAL.thick),
        CORAL.forks + (size > CORAL.branchy ? 1 : 0)
    );
    return framed([[...facesOf('body', branches), ...tips.flatMap((tip) => knob(random, tip, CORAL.knob))]], 'front');
}

/** A sea fan: how far it reaches, by size; how far it opens either side, in radians; its ribs; how uneven its edge is;
 * its foot. */
const FAN = { reach: [30, 52], spread: [0.8, 1], ribs: [5, 7], uneven: [0.86, 1], foot: 9 } as const;

/** A sea fan on its foot, folded along each rib. */
export function seaFan(random: Random, size: number): Model {
    const [reach, spread, ribs] = [
        bySize(random, FAN.reach, size),
        within(random, FAN.spread),
        drawCount(random, FAN.ribs)
    ];
    const root: Point = [0, -FAN.foot, 0];
    const edge = Array.from({ length: ribs + 1 }, (_, at): Point => {
        const angle = spread * ((2 * at) / ribs - 1);
        return [Math.sin(angle) * reach, -FAN.foot - Math.cos(angle) * reach * within(random, FAN.uneven), 0];
    });
    const folds = edge.slice(1).flatMap((to, at): Point[][] => {
        const from = edge[at]!;
        const ridge: Point = [
            ((from[0] + to[0]) / 2) * 1.02,
            -FAN.foot + ((from[1] + to[1]) / 2 + FAN.foot) * 1.02,
            reach * 0.09
        ];
        return [
            [root, from, ridge],
            [root, ridge, to]
        ];
    });
    const foot = limb(
        [
            [0, 0],
            [0, -FAN.foot - 2]
        ],
        [2, 1.6]
    );
    return framed([facesOf('body', [...foot, ...folds])], 'front');
}

/** Sponge tubes: how many; how wide each is, and how high, by size, and how much of that a short one has; how far it
 * leans; how near they stand, a share of a tube's width. */
const TUBES = {
    count: [3, 5],
    wide: [9, 13],
    high: [36, 62],
    short: [0.45, 1],
    lean: [-2.4, 2.4],
    apart: [0.74, 0.98]
} as const;
/** The rim of a tube, seen a little from over it: across and down, as shares of half its width. */
const RIM = [
    [-1, 0],
    [-0.45, -0.3],
    [0.45, -0.3],
    [1, 0],
    [0.45, 0.3],
    [-0.45, 0.3]
] as const;

/** Sponge tubes side by side, each open at its top, the tallest behind. */
export function tubes(random: Random, size: number): Model {
    const tallest = bySize(random, TUBES.high, size);
    let from = 0;
    const pipes = Array.from({ length: drawCount(random, TUBES.count) }, () => {
        const wide = within(random, TUBES.wide);
        const pipe = {
            middle: from + wide / 2,
            half: wide / 2,
            high: tallest * within(random, TUBES.short),
            lean: within(random, TUBES.lean)
        };
        from += wide * within(random, TUBES.apart);
        return pipe;
    });
    const drawn = pipes
        .toSorted((a, b) => b.high - a.high)
        .flatMap(({ middle, half, high, lean }) => {
            const top = middle + lean;
            // Three flats, from the foot to the rim's near side
            const cuts = [
                [-1, 0, 0],
                [-0.45, 0.3, 0.6],
                [0.45, 0.3, 0.6],
                [1, 0, 0]
            ] as const;
            const wall = cuts.map(([across, down, out]) => ({
                foot: [middle + across * half * 0.86, 0, out * half] as Point,
                rim: [top + across * half, -high + down * half, out * half] as Point
            }));
            const flats = wall.slice(1).flatMap((to, at) => quad(wall[at]!.foot, wall[at]!.rim, to.rim, to.foot));
            const mouth = (share: number) => [
                RIM.map(([x, y]): Point => [top + x * half * share, -high + y * half * share, 0])
            ];
            return facesOf<Tint>('body', flats).concat(facesOf('rim', mouth(1)), facesOf('deep', mouth(0.62)));
        });
    return framed([drawn], 'front');
}

/** Sea flowers: how many more than one, by size; how high the tallest is, by size, and how much of that a short one
 * has; how far each leans and how far apart they stand; how far its petals reach, how many; how often it has a leaf. */
const FLOWERS = {
    more: [0, 3],
    high: [24, 40],
    short: [0.6, 1],
    lean: [-4, 4],
    apart: [11, 15],
    petals: { reach: [5.4, 7.2], count: [5, 7] },
    leaf: 0.7
} as const;

/** Sea flowers side by side, open, then shut: the same stems, their petals folded in a bud. */
export function seaFlowers(random: Random, size: number): Model {
    const tallest = bySize(random, FLOWERS.high, size);
    let x = 0;
    const count = 1 + Math.round(within(random, FLOWERS.more) * size);
    const grown = Array.from({ length: count }, () => {
        const high = tallest * within(random, FLOWERS.short);
        const lean = within(random, FLOWERS.lean);
        const [foot, middle, head] = [
            [x, 0],
            [x + lean * 0.3, -high * 0.5],
            [x + lean, -high]
        ] as const;
        x += within(random, FLOWERS.apart);
        const side = drawOne(random, [-1, 1] as const);
        const leafAt = (across: number, up: number, out: number): Point => [
            middle[0] + side * across,
            middle[1] + 2 - up,
            out
        ];
        const leaf =
            random() < FLOWERS.leaf
                ? [
                      [leafAt(0, 0, 0), leafAt(6.4, 5, 0), leafAt(2.4, 4.8, 1)],
                      [leafAt(0, 0, 0), leafAt(6.4, 5, 0), leafAt(4.2, 1.2, 1.2)]
                  ]
                : [];
        const stem = facesOf<Tint>('leaf', [...limb([foot, middle, head], [1, 0.9, 0.7]), ...leaf]);
        return { stem, open: petals(random, head), shut: bud(random, head) };
    });
    return framed(
        [grown.flatMap(({ stem, open }) => stem.concat(open)), grown.flatMap(({ stem, shut }) => stem.concat(shut))],
        'front'
    );
}

/** An open flower: petals folded along their middles, round a cut heart. */
function petals(random: Random, [x, y]: readonly [number, number]): Faces {
    const count = drawCount(random, FLOWERS.petals.count);
    const [reach, turn] = [within(random, FLOWERS.petals.reach), random() * Math.PI];
    const wide = (2 * Math.PI) / count;
    const at = (angle: number, far: number) => roundAt([x, y], angle, far);
    const heart: Point = [x, y, 2.8];
    const shapes = Array.from({ length: count }, (_, petal) => {
        const angle = turn + petal * wide;
        const tip = at(angle, reach);
        return [
            [heart, at(angle - wide * 0.46, reach * 0.72), tip],
            [heart, tip, at(angle + wide * 0.46, reach * 0.72)]
        ];
    });
    return [...facesOf('body', shapes.flat()), ...knob(random, [x, y], 2)];
}

/** The same flower shut: a bud on its stem, its tip showing. */
function bud(random: Random, [x, y]: readonly [number, number]): Faces {
    const [half, high] = [between(random, 2.2, 2.9), between(random, 6.5, 8.5)];
    const outline: Point[] = [
        [x, y + 1.4, 0],
        [x - half, y - high * 0.35, 0],
        [x - half * 0.4, y - high, 0],
        [x + half * 0.5, y - high * 0.94, 0],
        [x + half, y - high * 0.3, 0]
    ];
    return [
        ...knob(random, [x, y - high * 0.9], 1.5),
        ...facesOf('body', mesh(outline, [near(random, [x, y - high * 0.4, 2.4], 0.6)]))
    ];
}

/** A worm: how thick its tube is; its plume's barbs, how many a side, how long the lowest, how high they reach. */
const WORM = { tube: 1.8, barbs: { count: [4, 5], long: [6, 7.6], high: [7, 9.5] } } as const;

/** A worm in its tube, `rows` of the grid high, its plume out, then drawn in, its tip left. */
export function worm(random: Random, rows: number): Model {
    const { barbs } = WORM;
    const top = -rows * GRID.line;
    const tube = facesOf(
        'shell',
        limb(
            [
                [0, 0],
                [0, top]
            ],
            [WORM.tube * 1.15, WORM.tube * 0.9]
        )
    );
    const [count, long, high] = [
        drawCount(random, barbs.count),
        within(random, barbs.long),
        within(random, barbs.high)
    ];
    // The highest first: each pair over the one above it
    const plume = Array.from({ length: count }, (_, at) => count - 1 - at).flatMap((barb) => {
        const y = top + 1 - (barb / count) * high;
        const reach = long * (1 - barb / (count * 1.7));
        return [-1, 1].flatMap((side): Point[][] => {
            const at = (across: number, up: number): Point => [side * reach * across, y - reach * up, 0];
            const root: Point = [0, y, 1.6];
            return [
                [root, at(1, 0.8), at(0.4, 0.8)],
                [root, at(1, 0.8), at(0.78, 0.15)]
            ];
        });
    });
    return framed(
        [
            [...tube, ...facesOf('body', plume)],
            [...knob(random, [0, top], 1.5), ...tube]
        ],
        'front'
    );
}

/** An anemone's low poly parts: its tentacles, each a drawing of its own, turned round its foot, the middle of its
 * box's foot, `at` pixels off the anemone's middle; its body, on the sand. */
export interface FacetedAnemone {
    tentacles: { solid: Solid<Tint>; at: number }[];
    body: Solid<Tint>;
}

/** An anemone: how long a tentacle is for each row of its characters', and how much of that it has; how far its end
 * bends on, a share of its angle; how thick it is at its foot, its bend and its tip; its knobs; its body, half as wide
 * and as high as this, its foot narrower. */
const ANEMONE = {
    row: 9.5,
    long: [0.78, 1.05],
    bend: [0.2, 0.7],
    thick: [2.5, 1.9, 1.2],
    knob: [1.7, 2.4],
    body: { half: [9.5, 11.5], high: 12, foot: 0.72 }
} as const;

/** An anemone of this shape: as many tentacles as its characters would have, spread as far. */
export function anemone(random: Random, shape: AnemoneShape): FacetedAnemone {
    const across = within(random, ANEMONE.knob);
    const half = within(random, ANEMONE.body.half);
    const { high, foot } = ANEMONE.body;
    const tentacles = anglesOf(shape).map((degrees, which) => {
        const angle = (degrees * Math.PI) / 180;
        const long = (shape.length + 1) * ANEMONE.row * within(random, ANEMONE.long);
        const past = angle * (1 + within(random, ANEMONE.bend));
        const bend = [Math.sin(angle) * long * 0.55, -Math.cos(angle) * long * 0.55] as const;
        const tip = [bend[0] + Math.sin(past) * long * 0.45, bend[1] - Math.cos(past) * long * 0.45] as const;
        const faces = [
            ...facesOf<Tint>(which % 2 ? 'under' : 'body', limb([[0, 0], bend, tip], ANEMONE.thick)),
            ...knob(random, tip, across)
        ];
        return { solid: rooted(faces), at: angle * half * 0.75 };
    });
    const at = (x: number, y: number, out = 0): Point => [half + x * half, high - y * high, out];
    const body = mesh(
        [at(-1, 0.62), at(-0.55, 0.92), at(0, 1), at(0.55, 0.92), at(1, 0.62), at(foot, 0), at(-foot, 0)],
        [near(random, at(-0.36, 0.5, 5), 2), near(random, at(0.36, 0.46, 5), 2)]
    );
    return { tentacles, body: { wide: 2 * half, high, faces: facesOf('body', body) } };
}

/** These faces, drawn round 0, 0, in a box whose foot has it in its middle: what the page turns them round. */
function rooted(faces: Faces): Solid<Tint> {
    const points = faces.flatMap((face) => face.points);
    const reach = Math.max(...points.map(([x]) => Math.abs(x)));
    const high = -Math.min(...points.map(([, y]) => y));
    return {
        wide: 2 * reach,
        high,
        faces: faces.map((face) => ({
            ...face,
            points: face.points.map(([x, y, z]): Point => [x + reach, y + high, z])
        }))
    };
}
