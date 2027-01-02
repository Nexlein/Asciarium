// The shapes of what grows on the seabed, drawn from rules and ranges
// (docs/adr/0030-the-decor-is-generated-from-rules.md): a stalk of kelp, a tuft of grass, a coral that branches, a sea
// fan, a bed of sea flowers, about as large as its characters are (pieces.ts). Its drawings in low poly
// (low-poly/) and in pixels (relief/) are both made from these, up from 0, 0 where it stands; a unit is a CSS pixel.
// Pure: no page.
import { upFrom } from '../low-poly/solids.ts';
import type { Limb } from '../low-poly/solids.ts';
import type { Place } from '../world/geometry.ts';
import { drawNear, drawOne, within } from '../world/chance.ts';
import type { Random, Range } from '../world/chance.ts';
import { bySize, scaled } from './pieces.ts';

/** A stalk of kelp: how far apart its leaves are, in pixels, one side then the other, and how often one is missing;
 * how thick it is at its foot, and how much of that is gone at its tip; how far it winds either way, and how far on in
 * its turn each leaf stands, in radians. The lowest leaf's length, in pixels, how much shorter the highest is, a share
 * of it, and how far off its length each may be; how wide each is for its length, and where it is widest; how far it
 * leans from upright, in radians. */
const KELP = {
    apart: [11, 15],
    missing: [0, 0.18],
    thick: [1.2, 1.8],
    thinner: [0.5, 0.75],
    winds: { far: [1.4, 3.6], each: [0.6, 1.05] },
    leaf: {
        long: [11, 16],
        shorter: [0.25, 0.5],
        stray: [0.85, 1.1],
        wide: [0.17, 0.24],
        widest: [0.34, 0.5],
        lean: [0.42, 1.02]
    }
} as const;

/** Grass: its blades, by size, about as many as in characters, and how far off that a tuft may be; how high the middle
 * ones are, by size, in pixels, and how far off that they may be, a share; how much shorter one may be, and how much
 * those at the edges are. How far they fan out either side, in radians, and how far off its place in the fan one may
 * lean; how far each bends outward, and where, a share of its length; how far apart they stand, how thick they are at
 * the foot. */
const GRASS = {
    blades: [3, 6],
    more: [-0.5, 1],
    high: [20, 34],
    stray: [0.9, 1.15],
    shorter: [0.6, 1],
    edge: [0.08, 0.32],
    fan: [0.45, 0.8],
    lean: [-0.12, 0.12],
    bend: [0.15, 0.55],
    bent: [0.45, 0.65],
    apart: [1.6, 2.6],
    thick: [1.1, 1.7]
} as const satisfies Record<string, Range>;

/** A coral that branches: how long its trunk is, by size, how thick, how far it leans, in radians; how much shorter
 * and thinner each branch is than the one it leaves; how far two part, in radians, and how much of its lean they keep;
 * how often three leave one; how many times it forks, the least and the most by size; and half the width of the knob
 * at each tip. */
const CORAL = {
    trunk: [13, 24],
    thick: [2.6, 3.4],
    lean: [-0.1, 0.1],
    shorter: [0.66, 0.84],
    thinner: [0.66, 0.78],
    part: [0.32, 0.66],
    upright: [0.55, 0.85],
    three: [0.05, 0.35],
    forks: { least: [1.5, 2.3], most: [2.7, 3.4] },
    knob: [1.9, 2.8]
} as const;

/** A sea fan: how far it reaches over its foot, by size, how wide it opens, half of it, and how far it leans, in
 * radians; its foot, how high by size, and half its width. */
const FAN = {
    reach: [30, 52],
    spread: [0.6, 1],
    lean: [-0.2, 0.2],
    foot: { high: [6.5, 10], half: [1.6, 2.5] }
} as const;

/** A bed of sea flowers: how many past the first, the least and the most by size; how high the tallest is, by size, and
 * how much of that each is; how far a head leans off its foot, and how far apart two stand; how often one has a leaf,
 * how far out that goes, a share of the flower's height, and how far up for that. */
const FLOWERS = {
    more: { least: [0, 1], most: [1, 3] },
    high: [24, 40],
    short: [0.6, 1],
    lean: [-4, 4],
    apart: [11, 15],
    leaf: { chance: 0.7, out: [0.17, 0.28], up: [0.5, 0.95] }
} as const;

/** What a flower's petals come in: the bed's own colour, or one beside it. */
const PETALS = ['body', 'petal'] as const;

/** A stalk of kelp `high` pixels high: a leaf at each bend, but for those missing, and its stem, over their feet. */
export function kelp(random: Random, high: number): { leaves: Limb[]; stem: Limb } {
    const { apart, thick, winds, leaf } = KELP;
    const [missing, thinner, widest] = [
        within(random, KELP.missing),
        within(random, KELP.thinner),
        within(random, leaf.widest)
    ];
    const count = Math.max(3, Math.round(high / within(random, apart)));
    const [far, each, from] = [within(random, winds.far), within(random, winds.each), random() * 2 * Math.PI];
    const [long, shorter, foot] = [within(random, leaf.long), within(random, leaf.shorter), within(random, thick)];
    const side = random() < 0.5 ? 1 : -1;
    const line = Array.from({ length: count + 1 }, (_, at): Place => {
        const share = at / count;
        // From its foot, winding farther and farther
        return [Math.sin(from + at * each) * far * Math.min(1, 2 * share), -share * high];
    });
    const leaves = line.slice(1).flatMap((bend, at): Limb[] => {
        // The last one goes on from the stalk's tip
        if (at < count - 1 && random() < missing) return [];
        const reach = long * (1 - (shorter * (at + 1)) / count) * within(random, leaf.stray);
        const lean = (at % 2 ? side : -side) * within(random, leaf.lean);
        const leafAt = (share: number) => upFrom(bend, lean, reach * share);
        return [{ line: [bend, leafAt(widest), leafAt(1)], widths: [0.4, reach * within(random, leaf.wide), 0.1] }];
    });
    return { leaves, stem: { line, widths: line.map((_, at) => foot * (1 - (thinner * at) / count)) } };
}

/** A tuft of seagrass: blades fanned out from one foot, each bent its own way outward. */
export function grass(random: Random, size: number): Limb[] {
    const { blades, more, high, stray, shorter, fan, lean, bend, apart, thick } = GRASS;
    const [edge, bent] = [within(random, GRASS.edge), within(random, GRASS.bent)];
    const count = Math.max(blades[0], Math.round(scaled(blades, size) + within(random, more)));
    const tall = scaled(high, size) * within(random, stray);
    const [spread, gap] = [within(random, fan), within(random, apart)];
    return Array.from({ length: count }, (_, at): Limb => {
        // From -1, the leftmost, to 1
        const aside = (2 * at) / (count - 1) - 1;
        const outward = Math.sign(aside) || (random() < 0.5 ? -1 : 1);
        const long = tall * within(random, shorter) * (1 - edge * Math.abs(aside));
        const angle = aside * spread + within(random, lean);
        const foot: Place = [(aside * gap * count) / 2, 0];
        const half = upFrom(foot, angle, long * bent);
        const tip = upFrom(half, angle + outward * within(random, bend), long * (1 - bent));
        const wide = within(random, thick);
        return { line: [foot, half, tip], widths: [wide, wide * 0.85, 0.12] };
    });
}

/** A coral that branches: its branches, each after those it bears, so it lies over their feet; where each ends, and
 * half the width of the knob there. */
export function coral(random: Random, size: number): { limbs: Limb[]; tips: Place[]; knob: number } {
    const tips: Place[] = [];
    const limbs: Limb[] = [];
    const [thinner, upright, three] = [
        within(random, CORAL.thinner),
        within(random, CORAL.upright),
        within(random, CORAL.three)
    ];
    const grow = (from: Place, angle: number, long: number, wide: number, forks: number): void => {
        const to = upFrom(from, angle, long);
        const ways = forks === 0 ? [] : random() < three ? [-1, 0, 1] : [-1, 1];
        for (const way of ways)
            grow(
                to,
                angle * upright + way * within(random, CORAL.part),
                long * within(random, CORAL.shorter),
                wide * thinner,
                forks - 1
            );
        limbs.push({ line: [from, to], widths: [wide, wide * 0.8] });
        if (forks === 0) tips.push(to);
    };
    grow(
        [0, 0],
        within(random, CORAL.lean),
        bySize(random, CORAL.trunk, size),
        within(random, CORAL.thick),
        drawNear(random, [scaled(CORAL.forks.least, size), scaled(CORAL.forks.most, size)])
    );
    return { limbs, tips, knob: within(random, CORAL.knob) };
}

/** What every sea fan has: how far it reaches over its foot, how wide it opens, half of it, and how far it leans, in
 * radians, and its foot. */
export const seaFan = (random: Random, size: number) => ({
    reach: bySize(random, FAN.reach, size),
    spread: within(random, FAN.spread),
    lean: within(random, FAN.lean),
    foot: { high: bySize(random, FAN.foot.high, size), half: within(random, FAN.foot.half) }
});

/** A sea flower without its petals: its stem's line from its foot to its head, what its petals come in, and, if it has
 * a leaf, how far that goes from the middle of the stem, across and down. */
export interface Flower {
    stem: readonly [Place, Place, Place];
    tint: (typeof PETALS)[number];
    leaf?: Place;
}

/** A bed of sea flowers side by side. */
export function seaFlowers(random: Random, size: number): Flower[] {
    const { more, high, short, lean, apart, leaf } = FLOWERS;
    const tallest = bySize(random, high, size);
    let x = 0;
    return Array.from({ length: 1 + drawNear(random, [scaled(more.least, size), scaled(more.most, size)]) }, () => {
        const [up, off] = [tallest * within(random, short), within(random, lean)];
        const stem = [
            [x, 0],
            [x + off * 0.3, -up * 0.5],
            [x + off, -up]
        ] as const;
        x += within(random, apart);
        const tint = drawOne(random, PETALS);
        if (random() >= leaf.chance) return { stem, tint };
        const out = up * within(random, leaf.out);
        return { stem, tint, leaf: [out * drawOne(random, [-1, 1] as const), -out * within(random, leaf.up)] };
    });
}
