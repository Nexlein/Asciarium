// What a wreck left, in low poly (docs/adr/0076-low-poly-on-the-seabed.md): a bottle, an anchor, a treasure chest, each
// drawn from rules and ranges (docs/adr/0030-the-decor-is-generated-from-rules.md). Pure: no page.
import { cap, facesOf, limb, quad, ring } from '../../low-poly/solids.ts';
import type { Point } from '../../low-poly/solids.ts';
import { drawCount, within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import { framed, strip } from './model.ts';
import type { Faces, Model } from './model.ts';

/** A bottle: half its width and its neck's, how high its body, its shoulder and its neck; how full it is of what is
 * left; how often it is corked, holds a drink, else, if corked, a message, and how far that leans; how much of it the
 * sand may cover. */
const BOTTLE = {
    half: [5.4, 6.6],
    neck: { half: [1.7, 2.2], high: [6, 11] },
    body: [15, 21],
    shoulder: [3.6, 5.2],
    full: [0.35, 0.7],
    chance: { corked: 0.7, drink: 0.45, message: 0.75 },
    message: [-2.2, 2.2],
    sinks: 0.3
} as const;

/** Where the flats of something round meet, seen from the front, as shares of its half width, and how far out. */
const ROUND = [
    [-1, 0],
    [-0.42, 0.7],
    [0.42, 0.7],
    [1, 0]
] as const;

/** The edge of something round at this height, `half` its width either side. */
const edgeAt = (y: number, half: number) => ROUND.map(([x, out]): Point => [x * half, y, out * half]);

/** A stretch of something round, seen from the front: three flats from one height and half width to another. */
function column(from: number, wide: number, to: number, wideThere: number): Point[][] {
    const [foot, top] = [edgeAt(from, wide), edgeAt(to, wideThere)];
    return foot.slice(1).flatMap((end, at) => quad(foot[at]!, top[at]!, top[at + 1]!, end));
}

/** A bottle standing in the sand: corked or open, empty, part full, or with a message in it. */
export function bottle(random: Random): Model {
    const { chance } = BOTTLE;
    const [half, thin] = [within(random, BOTTLE.half), within(random, BOTTLE.neck.half)];
    const body = within(random, BOTTLE.body);
    const neck = body + within(random, BOTTLE.shoulder);
    const top = neck + within(random, BOTTLE.neck.high);
    const isCorked = random() < chance.corked;
    const hasDrink = random() < chance.drink;
    const glass = facesOf('glass', [
        ...column(0, half * 0.92, -1.6, half),
        ...column(-1.6, half, -body, half),
        ...column(-body, half, -neck, thin),
        ...column(-neck, thin, -top, thin),
        ...column(-top + 1.4, thin + 0.7, -top, thin + 0.7)
    ]);
    const level = body * within(random, BOTTLE.full);
    const inside: Faces = hasDrink
        ? facesOf('drink', column(-1.8, half * 0.8, -level, half * 0.8))
        : isCorked && random() < chance.message
          ? message(random, body)
          : [];
    const cork = isCorked ? facesOf('cork', column(-top, thin * 0.85, -top - 2.8, thin * 0.95)) : [];
    const shine = facesOf('shine', [
        [
            [-half * 0.8, -3.4, 0],
            [-half * 0.8, -body + 1.4, 0],
            [-half * 0.62, -body + 1.8, 0],
            [-half * 0.66, -5, 0]
        ]
    ]);
    return framed([[...glass, ...inside, ...cork, ...(hasDrink ? [] : shine)]], 'front', { sinks: BOTTLE.sinks });
}

/** A message rolled up in a bottle's body, tied with a ribbon. */
function message(random: Random, body: number): Faces {
    const lean = within(random, BOTTLE.message);
    const middle = -body / 2;
    return [
        ...facesOf(
            'paper',
            limb(
                [
                    [-lean, -3],
                    [lean, -body + 3]
                ],
                [1.9, 1.9]
            )
        ),
        ...strip(
            'ribbon',
            [
                [-1.9, middle - 0.5],
                [1.9, middle + 0.5]
            ],
            1.1
        )
    ];
}

/** An anchor: how high its shank, how far its arms reach and how high they curve, half its stock's length and how far
 * it slants; how large it is, beside all this; how much of it the sand may cover. */
const ANCHOR = {
    high: [20, 24],
    reach: [7.5, 10],
    curve: [5, 8],
    stock: { half: [5.5, 8], slant: [-0.5, 0.5] },
    ring: 2.5,
    size: [1, 1.2],
    sinks: 0.18
} as const;

/** An anchor standing on its arms: its ring, its stock across, its shank, its two flukes. */
export function anchor(random: Random): Model {
    const [high, reach, curve] = [
        within(random, ANCHOR.high),
        within(random, ANCHOR.reach),
        within(random, ANCHOR.curve)
    ];
    const [half, slant] = [within(random, ANCHOR.stock.half), within(random, ANCHOR.stock.slant)];
    const shank = limb(
        [
            [0, -2],
            [0, -high]
        ],
        [1.8, 1.3]
    );
    const arms = [-1, 1].flatMap((side) => {
        const end = [side * reach, -curve - 1.2] as const;
        const arm = limb([[0, -1.6], [side * reach * 0.6, -curve * 0.36 - 1], end], [1.8, 1.5, 0.9]);
        const fluke = [reach + 1.8, reach - 3].map((far, inward): Point[] => [
            [side * far, -curve - 0.4 - inward, 0],
            [side * (reach + 0.6), -curve - 5, 0],
            [end[0], -curve - 0.6, 1.2]
        ]);
        return arm.concat(fluke);
    });
    const stock = limb(
        [
            [-half, -high + 3.4 + slant],
            [half, -high + 3.4 - slant]
        ],
        [1.2, 1.2]
    );
    const links = ring(random, [0, -high - 2.6, 0], { across: ANCHOR.ring, sides: 7 });
    const eye = limb(
        [...links, links[0]!].map(([x, y]) => [x, y] as const),
        [...links, links[0]!].map(() => 0.85)
    );
    return framed([facesOf('iron', [...shank, ...arms, ...stock, ...eye])], 'front', {
        size: within(random, ANCHOR.size),
        sinks: ANCHOR.sinks
    });
}

/** A treasure chest: half its width, how high its box and its lid; how far its lid opens; how wide its bands are, and
 * how far in; its lock, how much narrower its foot is; what is heaped in it, and where its jewel lies, a share of its
 * half width; how much of it the sand may cover. */
const CHEST = {
    half: [14, 17],
    box: [10, 12.5],
    lid: [5, 7],
    open: [6, 8.5],
    band: { wide: [2.2, 3.4], from: [2.4, 4.6] },
    lock: { half: [1.9, 3], high: [4.2, 6.2], foot: [0.45, 1] },
    heap: { count: [5, 7], high: [2.2, 5.2] },
    jewel: [-0.6, 0.6],
    sinks: 0.25
} as const;

/** An edge across a chest: how high, half how wide, how far toward the viewer. */
interface Edge {
    y: number;
    half: number;
    out: number;
}

/** A treasure chest, shut, then its lid lifted on the gold inside. */
export function chest(random: Random): Model {
    const [half, box, lid] = [within(random, CHEST.half), within(random, CHEST.box), within(random, CHEST.lid)];
    const open = within(random, CHEST.open);
    const [from, band] = [within(random, CHEST.band.from), within(random, CHEST.band.wide)];
    /** A flat of the chest between two of its edges, its bands across it. */
    const flat = (foot: Edge, top: Edge) => {
        /** From one share of its half width to another. */
        const stretch = (left: number, right: number) =>
            quad(
                [left * foot.half, foot.y, foot.out],
                [left * top.half, top.y, top.out],
                [right * top.half, top.y, top.out],
                [right * foot.half, foot.y, foot.out]
            );
        const [near, far] = [1 - from / foot.half, 1 - (from + band) / foot.half];
        return { wood: stretch(-1, 1), bands: [...stretch(-near, -far), ...stretch(far, near)] };
    };
    const front = flat({ y: 0, half: half - 1.2, out: 0 }, { y: -box, half, out: 1 });
    const [plate, hang] = [within(random, CHEST.lock.half), within(random, CHEST.lock.high)];
    const point = plate * within(random, CHEST.lock.foot);
    const lock = facesOf(
        'gold',
        cap(
            [
                [-plate, -box - 0.6, 1],
                [plate, -box - 0.6, 1],
                [point, -box - 0.6 + hang, 1],
                [-point, -box - 0.6 + hang, 1]
            ],
            [0, -box + 1.6, 2]
        )
    );
    const hole = facesOf('deep', [
        [
            [-0.7, -box + 1, 0],
            [0.7, -box + 1, 0],
            [0.4, -box + 3.2, 0],
            [-0.4, -box + 3.2, 0]
        ]
    ]);
    /** Its lid's two flats over this height: its front, then its top, further back. */
    const lidAt = (y: number) => {
        const bend = { y: y - lid * 0.55, half: half - 0.6, out: 0 };
        return [flat({ y, half, out: 1 }, bend), flat(bend, { y: y - lid, half: half - 2.6, out: -3 })];
    };
    const painted = (flats: ReturnType<typeof flat>[]): Faces => [
        ...facesOf(
            'wood',
            flats.flatMap(({ wood }) => wood)
        ),
        ...facesOf(
            'gold',
            flats.flatMap(({ bands }) => bands)
        )
    ];
    const count = drawCount(random, CHEST.heap.count);
    const heap = Array.from({ length: count + 1 }, (_, at): Point => [
        (half - 2) * ((2 * at) / count - 1),
        -box - (at % count ? within(random, CHEST.heap.high) : 0),
        at % 2 ? 1.5 : 0
    ]);
    const gold = heap.slice(1).flatMap((to, at) => {
        const start = heap[at]!;
        return quad([start[0], -box + 1, 2], start, to, [to[0], -box + 1, 2]);
    });
    const jewel = within(random, CHEST.jewel) * half;
    const stone = cap(ring(random, [jewel, -box - 2.6, 0], { across: 2.2, sides: 5, stray: 0.1 }), [
        jewel,
        -box - 3.2,
        2
    ]);
    const inside = facesOf('deep', [
        [
            [-half + 1, -box - open - 1, 0],
            [half - 1, -box - open - 1, 0],
            [half - 0.6, -box, 0],
            [-half + 0.6, -box, 0]
        ]
    ]);
    const shut = [...painted([...lidAt(-box), front]), ...lock, ...hole];
    const opened = [
        ...inside,
        ...facesOf('gold', gold),
        ...facesOf('tip', stone),
        ...painted([...lidAt(-box - open), front]),
        ...lock,
        ...hole
    ];
    return framed([shut, opened], 'front', { sinks: CHEST.sinks });
}
