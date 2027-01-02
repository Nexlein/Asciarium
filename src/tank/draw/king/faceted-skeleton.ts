// The owner's fish in low poly (docs/adr/0075-low-poly.md): the skeleton its characters make (king.ts) as flat faces
// in the visit's light, over the same cells as the one in pixels (skeleton.ts), so it swims, turns and is laid out as
// it does. Drawn from rules and ranges (docs/adr/0030-the-decor-is-generated-from-rules.md). Pure: no page.
import type { ColouredPart, FishParts } from '../../../../shared/fish.ts';
import { cap, facesOf, limb, mesh, near, quad, ring, slice } from '../../low-poly/solids.ts';
import type { Face, Point, Solid } from '../../low-poly/solids.ts';
import type { Lch, Paint } from '../../low-poly/tones.ts';
import { drawCount, drawOne, within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import type { Foot } from './crown.ts';
import { CELL, HIGH } from './skeleton.ts';

/** What its faces are painted with: its fish's parts, its teeth, its eye's socket, the line of its gill. */
type BoneColour = ColouredPart | 'tooth' | 'socket' | 'crease';

/** A character's part of the drawing, cut from the whole; `hinge`, what its jaw, ahead of the corner of its mouth,
 * turns round as it opens: that corner, from the top left of this part. */
export interface FacetDrawing extends Solid<BoneColour> {
    style: 'facets';
    hinge: readonly [x: number, y: number];
}

/** The spine, down the middle of the drawing. */
const SPINE = HIGH / 2;

/** Its tail: where it narrows to the spine; how high each lobe rises, how far in its fork goes and how far back and up
 * the middle of its trailing edge is; where each lobe is thickest, and by how much. */
const TAIL = {
    root: [12, 7.6, 1.9],
    lobe: [5, 7.2],
    end: [0, 1],
    fork: [3.4, 7],
    edge: { back: [1.4, 2.6], up: [0.42, 0.58] },
    thick: { from: [4.2, 5.4], up: 0.48, out: [1.4, 2.6] }
} as const;
/** Its spine: how high each vertebra swells over it, just before a pair of ribs. */
const VERTEBRA = { high: [1.2, 1.5], out: 1 } as const;
/** Its ribs: as long as this at most; how far back their tips sweep, how far of it by their middle; how thick they
 * are. */
const RIBS = { long: 8, back: [3.2, 5.2], bend: 0.38, thick: [1, 1.35] } as const;
/** Its skull, a wedge pointed at its snout: how high over the spine and how deep under it; how far its top runs flat,
 * and its throat; how its top slopes, straight at 1 and fuller over it; how high its snout still is; how far off a
 * point inside it may be. Its back, bowed out or in, by how much. */
const SKULL = {
    high: [6.8, 7.9],
    deep: [5.8, 7.8],
    flat: [2, 3.2],
    throat: [1.6, 3],
    slope: [1, 1.35],
    snout: [0.5, 1.3],
    tip: 54,
    stray: 0.3,
    backs: [
        { way: 'out', bow: [2, 4] },
        { way: 'in', bow: [1.8, 2.8] }
    ]
} as const;
/** Its mouth: how far in its corner is, and how far under the spine; where its chin is; how likely it has teeth, how
 * far apart and how long. */
const MOUTH = {
    long: [4.4, 7.4],
    droop: [1, 1.7],
    chin: { x: [51.4, 52.6], y: [2.5, 3] },
    toothed: 0.7,
    teeth: { apart: [1.5, 2.1], long: [1.1, 1.6] }
} as const;
/** The line of its gill, bowed as its back is: how high, how much, how far in front of the back. */
const GILL = { high: [3, 4.4], bow: [1.4, 2.8], from: [2.2, 3.4], wide: 0.75 } as const;
/** Its eye: where, and how far over the spine at least under the top of the skull; its socket and its ember, how wide
 * and of how many sides; how likely it is a slit, upright or lying. */
const EYE = {
    x: [45, 46.4],
    over: [2.4, 3.8],
    under: 3.1,
    socket: { across: 2.35, sides: [6, 8] },
    ember: { across: 1.5, sides: [5, 6], out: 1.4 },
    slit: { chance: 0.35, thin: 0.65 },
    stray: 0.08
} as const;
/** The middle of its crown's foot: this far behind the crest, from this column on, and this far into the bone. */
const CROWNED = { behind: 1, from: 39.5, deep: 0.9 } as const;

type Bones = Face<BoneColour>[];

/** Its forked tail, a lobe either side of the spine. */
function tail(random: Random): Bones {
    const { root, lobe, end, fork, edge, thick } = TAIL;
    const [high, deep, up] = [within(random, lobe), within(random, fork), within(random, edge.up)];
    const lobes = [-1, 1].flatMap((side) =>
        mesh(
            [
                [root[0], SPINE, 0],
                [root[1], SPINE + side * root[2], 0],
                [within(random, end), SPINE + side * high, 0],
                [within(random, edge.back), SPINE + side * high * up, 0],
                [deep, SPINE + side * 0.3, 0]
            ],
            [[within(random, thick.from), SPINE + side * high * thick.up, within(random, thick.out)]]
        )
    );
    return facesOf('tail', lobes);
}

/** Its spine, a vertebra at the foot of each pair of ribs, and on into the skull. */
function spine(random: Random, count: number): Bones {
    const { high, out } = VERTEBRA;
    const first = 2 * CELL;
    const last = first + count * CELL;
    const vertebrae = Array.from({ length: count }, (_, at) => {
        const from = first + at * CELL - 0.6;
        const foot = first + (at + 1) * CELL - 1;
        const swell = within(random, high);
        return [-1, 1].flatMap((side) => {
            const [middle, tip]: Point[] = [
                [foot, SPINE, out],
                [foot, SPINE + side * swell, 0]
            ];
            const past: Point = [foot + 1.7, SPINE + side * 0.5, 0];
            return [[middle!, past, tip!]].concat(
                quad([from, SPINE, out], middle!, tip!, [from, SPINE + side * 0.5, 0])
            );
        });
    });
    const neck = limb(
        [
            [last - 1, SPINE],
            [last + CELL - 1, SPINE]
        ],
        [0.65, 0.65],
        out / 0.65
    );
    return facesOf('body', [...vertebrae.flat(), ...neck]);
}

/** A pair of ribs on each vertebra, as long as `sizes` say, swept back, a ridge along each. */
function ribs(random: Random, sizes: readonly number[]): Bones {
    const [back, thick] = [within(random, RIBS.back), within(random, RIBS.thick)];
    const pairs = sizes.flatMap((size, at) => {
        const foot = (3 + at) * CELL - 1.4;
        const long = size * RIBS.long;
        const sweep = back * size;
        return [-1, 1].flatMap((side) => {
            const tip: Point = [foot - sweep, SPINE + side * long, 0];
            const root: Point = [foot - thick, SPINE + side * 0.8, 0];
            const front: Point = [foot + thick * 0.8, SPINE + side * 0.8, 0];
            const middle: Point = [foot - sweep * RIBS.bend + 0.2, SPINE + side * long * 0.55, 1.2];
            const outer: Point = [middle[0] + thick * 0.95, middle[1] + side * 0.2, 0];
            const inner: Point = [middle[0] - thick * 0.9, middle[1] - side * 0.1, 0];
            return [
                [root, inner, middle],
                [root, front, middle],
                [front, outer, middle],
                [inner, tip, middle],
                [outer, tip, middle]
            ];
        });
    });
    return facesOf('body', pairs);
}

/** What the drawing of its skull tells the rest: the corner of its mouth, and the foot of its crown. */
interface Skull {
    faces: Bones;
    corner: readonly [x: number, y: number];
    crowned: readonly [x: number, y: number];
}

/** Its skull and all it holds, from this column on. */
function skull(random: Random, from: number): Skull {
    const { way, bow } = drawOne<(typeof SKULL.backs)[number]>(random, SKULL.backs);
    const bowed = within(random, bow);
    const back = (away: number) => from + bowed * (way === 'out' ? away ** 2 : 1 - away);
    const [high, deep] = [within(random, SKULL.high), within(random, SKULL.deep)];
    const crest = back(1) + within(random, SKULL.flat);
    const throat = back(1) + within(random, SKULL.throat);
    const [slope, snout] = [within(random, SKULL.slope), within(random, SKULL.snout)];
    const nose = SKULL.tip - 0.6;
    /** The top of the bone at a column: flat to the crest, then down to the snout. */
    const top = (x: number) => SPINE - high + (high - snout) * (Math.max(0, x - crest) / (nose - crest)) ** slope;
    const along = (share: number): Point => {
        const x = crest + (nose - crest) * share;
        return [x, top(x), 0];
    };
    const heart: Point = [back(0), SPINE, 0];
    const corner: Point = [nose - within(random, MOUTH.long), SPINE + within(random, MOUTH.droop), 0.8];
    const eye: Point = [within(random, EYE.x), 0, 0];
    const sight: Point = [eye[0], Math.max(top(eye[0]) + EYE.under, SPINE - within(random, EYE.over)), 0];

    const upper = mesh(
        [
            heart,
            [back(0.55), SPINE - high * 0.55, 0],
            [back(1), SPINE - high, 0],
            [crest, SPINE - high, 0],
            along(within(random, [0.28, 0.4])),
            along(within(random, [0.62, 0.74])),
            [nose + 0.2, SPINE - snout, 0],
            [SKULL.tip, SPINE + 0.35, 0],
            [nose - 0.5, SPINE + 0.95, 0],
            corner
        ],
        [
            near(random, [back(0.5) + 3.4, SPINE - high * 0.62, 3], SKULL.stray),
            near(random, [crest + 2.6, SPINE - high * 0.55, 3.6], SKULL.stray),
            near(random, [back(0) + 5, SPINE - 0.9, 2.8], SKULL.stray),
            near(random, [50, SPINE - 1.3, 2], SKULL.stray)
        ]
    );
    const chin: Point = [within(random, MOUTH.chin.x), SPINE + within(random, MOUTH.chin.y), 0];
    // Under its mouth, from its chin to its throat, cut below the corner of it: its jaw, what moves, lies ahead
    const under: readonly Point[] = [
        [chin[0] - 0.7, chin[1] + 1.1, 0],
        [(chin[0] + throat) / 2, SPINE + deep * 0.72 + 0.3, 0],
        [throat, SPINE + deep, 0]
    ];
    const past = under.findIndex(([x]) => x <= corner[0]);
    const [before, after] = [under[past - 1]!, under[past]!];
    const share = (before[0] - corner[0]) / (before[0] - after[0]);
    const below: Point = [corner[0], before[1] + (after[1] - before[1]) * share, 0];
    const cheek = mesh(
        [heart, corner, below, ...under.slice(past), [back(1), SPINE + deep, 0], [back(0.55), SPINE + deep * 0.55, 0]],
        [near(random, [back(0.4) + 3.6, SPINE + deep * 0.5, 1.8], SKULL.stray)]
    );
    const jaw = mesh([corner, [corner[0] + 0.9, corner[1] + 0.9, 0], chin, ...under.slice(0, past), below], []);

    const middle = Math.max(CROWNED.from, crest - CROWNED.behind);
    return {
        faces: [
            ...facesOf('body', [...upper, ...cheek]),
            ...facesOf('body', jaw).map(({ points, colour }) => ({ points, colour, jaw: true })),
            ...teeth(random, corner[0], nose - 1),
            ...gill(random, way, back(0)),
            ...ember(random, sight)
        ],
        corner: [corner[0], corner[1]],
        crowned: [middle, top(middle) + CROWNED.deep]
    };
}

/** Its teeth, hung from its upper jaw between the corner of its mouth and its snout, or none. */
function teeth(random: Random, from: number, to: number): Bones {
    if (random() >= MOUTH.toothed) return [];
    const apart = within(random, MOUTH.teeth.apart);
    const hung = Array.from({ length: Math.max(0, Math.ceil((to - from - 1.5) / apart)) }, (_, at): Point[] => {
        const x = from + 1.5 + at * apart;
        return [
            [x - 0.55, SPINE + 0.9, 0],
            [x + 0.55, SPINE + 0.9, 0],
            [x + 0.1, SPINE + 0.9 + within(random, MOUTH.teeth.long), 0]
        ];
    });
    return facesOf('tooth', hung);
}

/** The line of its gill, bowed as its back is, broken where the spine comes in. */
function gill(random: Random, way: 'out' | 'in', from: number): Bones {
    const [high, bow] = [within(random, GILL.high), within(random, GILL.bow)];
    const ahead = from + within(random, GILL.from);
    const at = (away: number): Point => [
        ahead + bow * (way === 'out' ? away ** 2 : 0.6 - Math.abs(away)),
        SPINE + away * high,
        0
    ];
    const stretches = [
        [-1, -0.55],
        [-0.55, -0.16],
        [0.16, 0.55],
        [0.55, 1]
    ] as const;
    const line = stretches.flatMap(([start, end]) => {
        const [a, b] = [at(start), at(end)];
        return quad(a, [a[0] + GILL.wide, a[1], 0], [b[0] + GILL.wide, b[1], 0], b);
    });
    return facesOf('crease', line);
}

/** Its eye, an ember cut as a stone, or a slit, in its socket. */
function ember(random: Random, middle: Point): Bones {
    const { socket, ember: stone, slit, stray } = EYE;
    const thin = random() < slit.chance ? drawOne(random, ['upright', 'lying'] as const) : undefined;
    const round = ring(random, middle, {
        across: thin === 'upright' ? slit.thin : stone.across,
        down: thin === 'lying' ? slit.thin : stone.across,
        sides: thin ? 4 : drawCount(random, stone.sides),
        turn: thin ? 0 : random() * Math.PI,
        stray
    });
    const hole = ring(random, middle, {
        across: socket.across,
        sides: drawCount(random, socket.sides),
        turn: random() * Math.PI,
        stray
    });
    return [...facesOf('socket', [hole]), ...facesOf('eye', cap(round, [middle[0], middle[1], stone.out]))];
}

/** Its bones, facing right, cut in a part for each character of its line, and the foot of its crown, as drawSkeleton
 * gives them (skeleton.ts). */
export function drawFacetedSkeleton(sizes: readonly number[], random: Random): { cells: FacetDrawing[]; foot: Foot } {
    const from = (2 + sizes.length) * CELL;
    const { faces: head, corner, crowned } = skull(random, from);
    const faces = [...tail(random), ...spine(random, sizes.length), ...ribs(random, sizes), ...head];
    return {
        cells: Array.from({ length: from / CELL + 3 }, (_, at) => ({
            style: 'facets',
            wide: CELL,
            high: HIGH,
            faces: slice(faces, at * CELL, (at + 1) * CELL),
            hinge: [corner[0] - at * CELL, corner[1]]
        })),
        foot: { along: (crowned[0] - from) / 10, down: 0.5 - (SPINE - crowned[1]) / 10 }
    };
}

/** Its bones in ink: a step off the page's, room left for its lights at Midnight and for its shades in Daylight. The
 * socket of its eye: dark at Midnight, pale in Daylight, so the ember stands out in both. */
const INK: Paint = { night: { l: 0.89, c: 0.024, h: 269 }, day: { l: 0.414, c: 0.057, h: 268 }, deep: 1.15 };
const SOCKET: Paint = {
    night: { l: 0.155, c: 0.012, h: 269 },
    day: { l: 0.863, c: 0.075, h: 86 },
    flat: 3,
    hollow: true
};
/** How light a part with a hue is, and how vivid at most, in each theme. */
const HUED = { night: { l: 0.755, c: 0.17 }, day: { l: 0.6, c: 0.15 } } as const;

const painted = (colour: FishParts['colours'][ColouredPart]): Paint => {
    if (colour === 'ink') return INK;
    const of = (theme: 'night' | 'day'): Lch => ({ ...HUED[theme], h: colour });
    return { night: of('night'), day: of('day') };
};

/** What its faces are painted with, in its fish's colours. */
export function bonePaints({ tail: end, body, eye }: FishParts['colours']): Record<BoneColour, Paint> {
    const bone = painted(body);
    return {
        tail: painted(end),
        body: bone,
        eye: painted(eye),
        tooth: { ...bone, flat: 5 },
        socket: SOCKET,
        crease: { ...bone, flat: 0 }
    };
}
