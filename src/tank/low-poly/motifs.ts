// Low poly drawings that stand in a character's place and take its colour (docs/adr/0076-low-poly-on-the-seabed.md),
// as the pixel motifs do (src/tank/pixel-art/motifs.ts): a bubble, its pop, a crumb of food, a shred of weed, a star,
// each drawn from rules and ranges, a unit a CSS pixel. The seabed's are its own (src/tank/seabed/low-poly/motifs.ts),
// and the weather's (weather.ts). Pure: no page.
import { drawCount, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { cap, facesOf, near, quad, ring, roundAt } from './solids.ts';
import type { Point, Solid } from './solids.ts';
import type { Place } from '../world/geometry.ts';

/** What a motif's face is painted with: the colour around it, at the tone its light gives it; or that colour held
 * lighter, darker or thin, as a pixel motif's (TONES in src/tank/pixel-art/rows.ts). */
export type MotifTint = 'own' | 'light' | 'dark' | 'glow';
export type Motif = Solid<MotifTint>;

/** A bubble: its sides; how even its rim is; how far in the rim's inner edge is, a share of its radius; under this
 * radius, in pixels, it is a cut stone, too small for a rim. */
const BUBBLE = { sides: [6, 8], stray: 0.06, inner: 0.66, stone: 2.4 } as const;
/** The glint on something round, as shares of its radius from its middle, and how far off each of its corners may
 * be. */
const GLINT = {
    corners: [
        [-0.52, -0.12],
        [-0.14, -0.58],
        [-0.1, -0.2]
    ],
    stray: 0.1
} as const;

/** The glint on something `radius` round: a sliver up its left. */
export const glint = (random: Random, [x, y]: Place, radius: number): Point[] =>
    GLINT.corners.map(([across, down]) =>
        near(random, [x + radius * across, y + radius * down, 0], radius * GLINT.stray)
    );

/** A round's rim cut in flats: its edge, and the same points further in. */
export const flats = (edge: readonly Point[], inside: readonly Point[]): Point[][] =>
    edge.flatMap((from, at) => {
        const next = (at + 1) % edge.length;
        return quad(from, edge[next]!, inside[next]!, inside[at]!);
    });

/** A bubble `radius` pixels round: a rim cut in flats, thin inside, a glint; a small one a cut stone. */
export function bubble(random: Random, radius: number): Motif {
    const middle: Point = [radius, radius, 0];
    const rim = ring(random, middle, {
        across: radius / (1 + BUBBLE.stray),
        sides: drawCount(random, BUBBLE.sides),
        turn: random() * Math.PI,
        stray: BUBBLE.stray
    });
    const box = { wide: 2 * radius, high: 2 * radius };
    if (radius < BUBBLE.stone)
        return { ...box, faces: facesOf('own', cap(rim, [radius * 0.85, radius * 0.8, radius])) };
    const { inner } = BUBBLE;
    const inside = rim.map(([x, y]): Point => [
        radius + (x - radius) * inner,
        radius + (y - radius) * inner,
        radius * 0.4
    ]);
    return {
        ...box,
        faces: facesOf<MotifTint>('own', flats(rim, inside)).concat(
            facesOf('glow', [inside]),
            facesOf('light', [glint(random, [radius, radius], radius)])
        )
    };
}

/** A pop: how many shards fly off, how uneven the room between them, as a share of it, from how far to how far from
 * where the bubble was, how wide each is; the side of its box, all in pixels. */
const POP = { shards: [5, 7], stray: 0.4, from: [1.8, 2.6], to: [4.6, 6.4], wide: [0.7, 1.3], box: 13 } as const;

/** A bubble popped: shards of its rim round where it was, flying off. */
export function pop(random: Random): Motif {
    const count = drawCount(random, POP.shards);
    const turn = random() * Math.PI;
    const middle = [POP.box / 2, POP.box / 2] as const;
    const shards = Array.from({ length: count }, (_, shard) => {
        const angle = turn + ((shard + random() * POP.stray) * 2 * Math.PI) / count;
        const [from, to, wide] = [within(random, POP.from), within(random, POP.to), within(random, POP.wide)];
        const far = (from + to) / 2;
        const [tail, tip] = [roundAt(middle, angle, from), roundAt(middle, angle, to)];
        return [
            [tail, roundAt(middle, angle - wide / far, far, 0.8), tip],
            [tail, tip, roundAt(middle, angle + wide / far, far)]
        ];
    });
    return { wide: POP.box, high: POP.box, faces: facesOf('own', shards.flat()) };
}

/** A crumb of food: its sides, how far across from its middle, in pixels, and how uneven. */
const CRUMB = { sides: [4, 5], across: [1.7, 2.9], stray: 0.24 } as const;

/** A crumb of food: a grain cut in a few faces. */
export function crumb(random: Random): Motif {
    return stone(random, drawCount(random, CRUMB.sides), within(random, CRUMB.across), CRUMB.stray);
}

/** A shred of weed: how long and how wide it is, in pixels; where along it it is widest, and how far its ridge lies off
 * its middle, shares of its length and of its width. */
const SHRED = { long: [7, 14], wide: [2.4, 4.6], belly: [0.3, 0.7], ridge: [0.25, 0.75] } as const;

/** A shred of weed a current carries: a leaf folded along its ridge. */
export function shred(random: Random): Motif {
    const [wide, high] = [within(random, SHRED.long), within(random, SHRED.wide)];
    const at = () => wide * within(random, SHRED.belly);
    const edge: Point[] = [
        [0, high * random(), 0],
        [at(), 0, 0],
        [wide, high * random(), 0],
        [at(), high, 0]
    ];
    return { wide, high, faces: facesOf('own', cap(edge, [at(), high * within(random, SHRED.ridge), high / 2])) };
}

/** Where a cut stone's highest point is, across and down it, as shares of its radius from its box's corner. */
const HEART = [0.7, 1.1] as const;

/** A stone `across` round at most, in a box of its own, cut from its rim to a point off its middle, toward the
 * viewer. */
export function stone(random: Random, sides: number, across: number, stray: number): Motif {
    const middle: Point = [across, across, 0];
    const rim = ring(random, middle, { across: across / (1 + stray), sides, turn: random() * Math.PI, stray });
    const off = () => across * within(random, HEART);
    return { wide: 2 * across, high: 2 * across, faces: facesOf('own', cap(rim, [off(), off(), across])) };
}

/** A star: how many arms it has; how far out the corners between them are, a share of its radius. */
const STAR = { arms: [4, 8], between: [0.25, 0.55] } as const;

/** A star `radius` pixels round, of as many arms as told or drawn, cut to its middle. */
export function star(random: Random, radius: number, arms = drawCount(random, STAR.arms)): Motif {
    const turn = random() * Math.PI;
    const short = radius * within(random, STAR.between);
    const points = Array.from({ length: 2 * arms }, (_, at) =>
        roundAt([radius, radius], turn + (at * Math.PI) / arms, at % 2 ? short : radius)
    );
    return { wide: 2 * radius, high: 2 * radius, faces: facesOf('own', cap(points, [radius, radius, radius / 2])) };
}

/** How many arms a snowflake has, always. */
const FLAKE_ARMS = 6;

/** A snowflake `radius` pixels round. */
export const flake = (random: Random, radius: number): Motif => star(random, radius, FLAKE_ARMS);
