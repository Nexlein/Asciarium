// What grows on the seabed, in low poly (docs/adr/0076-low-poly-on-the-seabed.md): a starfish, corals that branch, sea
// fans, sponge tubes, sea flowers, a worm and its plume, an anemone, each drawn from rules and ranges
// (docs/adr/0030-the-decor-is-generated-from-rules.md), about as large as its characters are
// (src/tank/seabed/pieces.ts). Pure: no page.
import { facesOf, limb, mesh, near, roundAt, upFrom } from '../../low-poly/solids.ts';
import type { Place, Point, Solid } from '../../low-poly/solids.ts';
import { drawCount, drawNear, drawOne, within } from '../../world/chance.ts';
import type { Random, Range } from '../../world/chance.ts';
import { GRID } from '../grid.ts';
import { anglesOf, scaled } from '../pieces.ts';
import type { AnemoneShape } from '../pieces.ts';
import { column, FLAT, framed, rooted, stone } from './model.ts';
import type { Faces, Model } from './model.ts';
import type { Tint } from './tints.ts';

/** A number near what a range gives a thing of this size: up to `STRAY` of it off. */
const bySize = (random: Random, range: Range, size: number) => scaled(range, size) * within(random, STRAY);
const STRAY = [0.88, 1.12] as const;

/** A knob at a tip: a stone cut in five. */
const knob = (random: Random, middle: Place, across: number): Faces =>
    facesOf('tip', stone(random, middle, { across, out: across * 0.9, sides: 5, turn: random() * Math.PI }));

/** Rays round a middle, each folded along its own: a star's arms, a flower's petals. `reach` says how far each goes;
 * `side`, where its two sides lie, how far round of the room it has and how far out; `out`, how far its middle comes
 * toward the viewer. */
function rays(
    random: Random,
    middle: Place,
    {
        count,
        reach,
        side,
        out
    }: { count: number; reach: () => number; side: { round: number; far: number }; out: number }
): Point[][] {
    const turn = random() * Math.PI;
    const wide = (2 * Math.PI) / count;
    const heart: Point = [...middle, out];
    return Array.from({ length: count }, (_, ray) => {
        const angle = turn + ray * wide;
        const tip = roundAt(middle, angle, reach());
        return [
            [heart, roundAt(middle, angle - wide * side.round, side.far), tip],
            [heart, tip, roundAt(middle, angle + wide * side.round, side.far)]
        ];
    }).flat();
}

/** A starfish: how far its arms reach and how much they differ, how far its body does between them, as a share; how
 * often it has a sixth. */
const STAR = { reach: [10, 12.5], uneven: [0.9, 1.06], body: [0.38, 0.52], sixth: 0.1 } as const;

/** A starfish seen from above, each arm folded along its middle, turned any way. */
export function starfish(random: Random): Model {
    const reach = within(random, STAR.reach);
    const arms = rays(random, [0, 0], {
        count: random() < STAR.sixth ? 6 : 5,
        reach: () => reach * within(random, STAR.uneven),
        side: { round: 0.5, far: reach * within(random, STAR.body) },
        out: 3.4
    });
    return framed([facesOf('body', arms)], 'front');
}

/** A coral that branches: how long its trunk is, by size, how thick, how far it leans, in radians; how much shorter and
 * thinner each branch is than the one it leaves; how far two part, in radians; how often three leave one; how many
 * times it forks, and the size past which it does once more; its knobs. */
const CORAL = {
    trunk: [13, 24],
    thick: [2.6, 3.4],
    lean: [-0.1, 0.1],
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
    const tips: Place[] = [];
    const branches: Point[][] = [];
    const grow = (from: Place, angle: number, long: number, wide: number, forks: number): void => {
        const to = upFrom(from, angle, long);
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
        within(random, CORAL.lean),
        bySize(random, CORAL.trunk, size),
        within(random, CORAL.thick),
        CORAL.forks + (size > CORAL.branchy ? 1 : 0)
    );
    return framed([[...facesOf('body', branches), ...tips.flatMap((tip) => knob(random, tip, CORAL.knob))]], 'front');
}

/** A sea fan: how far it reaches, by size; how far it opens either side, in radians; its ribs; how uneven its edge is;
 * its foot; how far it leans, in radians. */
const FAN = {
    reach: [30, 52],
    spread: [0.6, 1],
    ribs: [4, 8],
    uneven: [0.72, 1],
    foot: 9,
    lean: [-0.2, 0.2]
} as const;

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
    return framed([facesOf('body', [...foot, ...folds])], 'front', { lean: within(random, FAN.lean) });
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
const RIM_DOWN = 0.3;
const RIM = [
    [-1, 0],
    [-FLAT, -RIM_DOWN],
    [FLAT, -RIM_DOWN],
    [1, 0],
    [FLAT, RIM_DOWN],
    [-FLAT, RIM_DOWN]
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
            // From the foot to the rim's near side
            const flats = column([middle, 0, half * 0.86], [top, -high, half, RIM_DOWN]);
            const mouth = (share: number) => [
                RIM.map(([x, y]): Point => [top + x * half * share, -high + y * half * share, 0])
            ];
            return facesOf<Tint>('body', flats).concat(facesOf('rim', mouth(1)), facesOf('deep', mouth(0.62)));
        });
    return framed([drawn], 'front');
}

/** Sea flowers: how many more than one, by size; how high the tallest is, by size, and how much of that a short one
 * has; how far each leans and how far apart they stand; how far its petals reach, how many, how full, the share of
 * their reach they are widest at; its bud, half as wide and as high as this; how often it has a leaf. */
const FLOWERS = {
    more: { least: [0, 1], most: [1, 3] },
    high: [24, 40],
    short: [0.6, 1],
    lean: [-4, 4],
    apart: [11, 15],
    petals: { reach: [5.4, 7.2], count: [5, 7], full: [0.6, 0.82] },
    bud: { half: [2.2, 2.9], high: [6.5, 8.5], stray: 0.3 },
    leaf: 0.7
} as const;

/** What a flower's petals come in: the bed's own colour, or one beside it. */
const PETALS = ['body', 'petal'] as const;

/** Sea flowers side by side, open, then shut: the same stems, their petals folded in a bud. */
export function seaFlowers(random: Random, size: number): Model {
    const tallest = bySize(random, FLOWERS.high, size);
    let x = 0;
    const { least, most } = FLOWERS.more;
    const count = 1 + drawNear(random, [scaled(least, size), scaled(most, size)]);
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
        const tint = drawOne(random, PETALS);
        return { stem, open: petals(random, head, tint), shut: bud(random, head, tint) };
    });
    return framed(
        [grown.flatMap(({ stem, open }) => stem.concat(open)), grown.flatMap(({ stem, shut }) => stem.concat(shut))],
        'front'
    );
}

/** An open flower, its petals in this tint, folded along their middles, round a cut heart. */
function petals(random: Random, head: Place, tint: Tint): Faces {
    const reach = within(random, FLOWERS.petals.reach);
    const open = rays(random, head, {
        count: drawCount(random, FLOWERS.petals.count),
        reach: () => reach,
        side: { round: 0.46, far: reach * within(random, FLOWERS.petals.full) },
        out: 2.8
    });
    return [...facesOf(tint, open), ...knob(random, head, 2)];
}

/** The same flower shut: a bud on its stem, its tip showing. */
function bud(random: Random, [x, y]: Place, tint: Tint): Faces {
    const [half, high] = [within(random, FLOWERS.bud.half), within(random, FLOWERS.bud.high)];
    const outline: Point[] = [
        [x, y + 1.4, 0],
        [x - half, y - high * 0.35, 0],
        [x - half * 0.4, y - high, 0],
        [x + half * 0.5, y - high * 0.94, 0],
        [x + half, y - high * 0.3, 0]
    ];
    return [
        ...knob(random, [x, y - high * 0.9], 1.5),
        ...facesOf(tint, mesh(outline, [near(random, [x, y - high * 0.4, 2.4], FLOWERS.bud.stray)]))
    ];
}

/** A worm: how thick its tube is; its plume's barbs, how many a side, how long the lowest and what share of that the
 * highest is shorter by, how high they reach, how steeply they rise; how far its plume leans; the tip of it left once
 * it is drawn in. */
const WORM = {
    tube: [1.5, 2.1],
    barbs: { count: [3, 5], long: [5.6, 7.6], shorter: [0.35, 0.75], high: [7, 9.5], rise: [0.45, 1] },
    lean: [-1.6, 1.6],
    tip: [1.2, 1.8]
} as const;

/** A worm in its tube, `rows` of the grid high, its plume out, then drawn in, its tip left. */
export function worm(random: Random, rows: number): Model {
    const { barbs } = WORM;
    const top = -rows * GRID.line;
    const thick = within(random, WORM.tube);
    const tube = facesOf(
        'shell',
        limb(
            [
                [0, 0],
                [0, top]
            ],
            [thick * 1.15, thick * 0.9]
        )
    );
    const count = drawCount(random, barbs.count);
    const [long, shorter, high, rise] = [
        within(random, barbs.long),
        within(random, barbs.shorter),
        within(random, barbs.high),
        within(random, barbs.rise)
    ];
    const lean = within(random, WORM.lean);
    // The highest first: each pair over the one above it
    const plume = Array.from({ length: count }, (_, at) => count - 1 - at).flatMap((barb) => {
        const share = barb / count;
        const [x, y] = [share * lean, top + 1 - share * high];
        const reach = long * (1 - share * shorter);
        return [-1, 1].flatMap((side): Point[][] => {
            const at = (across: number, up: number): Point => [x + side * reach * across, y - reach * up, 0];
            const root: Point = [x, y, 1.6];
            return [
                [root, at(1, rise), at(0.4, 0.8)],
                [root, at(1, rise), at(0.78, 0.15)]
            ];
        });
    });
    return framed(
        [
            [...tube, ...facesOf('body', plume)],
            [...knob(random, [0, top], within(random, WORM.tip)), ...tube]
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
 * and as high as this, its foot narrower, how high its shoulders are, a share of that, how far off its two tops may
 * be. */
const ANEMONE = {
    row: 9.5,
    long: [0.78, 1.05],
    bend: [0.2, 0.7],
    thick: [2.5, 1.9, 1.2],
    knob: [1.7, 2.4],
    body: { half: [9.5, 11.5], high: [9.5, 15], foot: [0.6, 0.95], shoulder: [0.52, 0.72], stray: 1 }
} as const;

/** An anemone of this shape: as many tentacles as its characters would have, spread as far. */
export function anemone(random: Random, shape: AnemoneShape): FacetedAnemone {
    const across = within(random, ANEMONE.knob);
    const half = within(random, ANEMONE.body.half);
    const [high, foot] = [within(random, ANEMONE.body.high), within(random, ANEMONE.body.foot)];
    const shoulders = [within(random, ANEMONE.body.shoulder), within(random, ANEMONE.body.shoulder)] as const;
    const { stray } = ANEMONE.body;
    const tentacles = anglesOf(shape).map((degrees, which) => {
        const angle = (degrees * Math.PI) / 180;
        const long = (shape.length + 1) * ANEMONE.row * within(random, ANEMONE.long);
        const past = angle * (1 + within(random, ANEMONE.bend));
        const bend = upFrom([0, 0], angle, long * 0.55);
        const tip = upFrom(bend, past, long * 0.45);
        const faces = [
            ...facesOf<Tint>(which % 2 ? 'under' : 'body', limb([[0, 0], bend, tip], ANEMONE.thick)),
            ...knob(random, tip, across)
        ];
        return { solid: rooted(faces), at: angle * half * 0.75 };
    });
    const at = (x: number, y: number, out = 0): Point => [half + x * half, high - y * high, out];
    const body = mesh(
        [
            at(-1, shoulders[0]),
            at(-0.55, 0.92),
            at(0, 1),
            at(0.55, 0.92),
            at(1, shoulders[1]),
            at(foot, 0),
            at(-foot, 0)
        ],
        [near(random, at(-0.36, 0.5, 5), stray), near(random, at(0.36, 0.46, 5), stray)]
    );
    return { tentacles, body: { wide: 2 * half, high, faces: facesOf('body', body) } };
}
