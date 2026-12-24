// The seabed's landscape in low poly (docs/adr/0076-low-poly-on-the-seabed.md): a rock with its cave, a stalk of kelp,
// a tuft of grass, each drawn from rules and ranges (docs/adr/0030-the-decor-is-generated-from-rules.md) and as large
// as its characters are (src/tank/seabed/pieces.ts). Pure: no page.
import { facesOf, limb, mesh, near, quad, upFrom } from '../../low-poly/solids.ts';
import type { Place, Point, Solid } from '../../low-poly/solids.ts';
import { within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import { GRID } from '../grid.ts';
import type { Rock } from '../pieces.ts';
import { framed, rooted } from './model.ts';
import type { Faces, Model } from './model.ts';
import type { Tint } from './tints.ts';

/** How a rock is cut: how far apart the corners of its outline stand, in columns, the fewest it has, and how far off
 * its height each may be, a share of it; the points of its face, a row of them for so many pixels of its height, how
 * high up the first row and how near its top the last, shares of its height, how many for each corner, and how far
 * toward the viewer they come, its foot less. */
const ROCK = {
    corners: { apart: [2.6, 4.4], fewest: 5, stray: [0.92, 1.06] },
    face: { each: 26, up: [0.24, 0.72], per: [0.5, 0.8], out: [13, 24] },
    foot: [4, 8]
} as const;
/** A cave: how high its arch is, in pixels, and how much of the rock it leaves over it; where the arch's shoulders and
 * its top stand, shares of its width and height, and how far off each may be; how large the dark in it is, a share of
 * it, and how far toward the viewer its edge comes. */
const CAVE = {
    high: [31, 37],
    over: 5,
    shoulder: [0.05, 0.72],
    top: [0.26, 1],
    stray: 0.07,
    thick: [0.82, 0.88],
    deep: 7
} as const;

/** A rock cut in facets, over columns `column` pixels wide: straight from corner to corner of its outline, which its
 * height at each column then follows, so what stands on it, walks over it or rests there does on what is drawn. */
export function cutRock(
    random: Random,
    { profile, cave }: Pick<Rock, 'profile' | 'cave'>,
    column: number
): { profile: number[]; solid: Solid<Tint> } {
    const cols = profile.length;
    const { corners, face, foot } = ROCK;
    const count = Math.max(corners.fewest, Math.round(cols / within(random, corners.apart)));
    // From one foot to the other: across in columns, up in rows
    const outline = Array.from({ length: count + 1 }, (_, at): readonly [number, number] => {
        if (at % count === 0) return [at && cols, 0];
        const across = ((at + within(random, [-0.25, 0.25])) / count) * cols;
        return [across, profile[Math.floor(across)]! * within(random, corners.stray)];
    });
    const heightAt = (across: number) => {
        const next = Math.max(
            1,
            outline.findIndex(([at]) => at >= across)
        );
        const [[from, low], [to, high]] = [outline[next - 1]!, outline[next]!];
        return low + ((high - low) * (across - from)) / (to - from);
    };
    const cut = profile.map((_, col) => heightAt(col + 0.5));
    const tall = Math.max(...outline.map(([, up]) => up)) * GRID.line;
    const point = (across: number, up: number, out: number): Point => [across * column, tall - up * GRID.line, out];
    // Its face: rows of points, fewer higher up, each as far up as its share of the rock's height there
    const rows = Math.max(2, Math.round(tall / face.each));
    const points = Array.from({ length: rows }, (_row, row) => {
        const high = row / (rows - 1);
        const most = Math.max(2, Math.round(count * within(random, face.per) * (1 - 0.4 * high)));
        const [low, top] = face.up;
        return Array.from({ length: most }, (_, at) => {
            const across = ((at + within(random, [0.25, 0.75])) / most) * (1 - 0.3 * high) + 0.15 * high;
            const up = heightAt(across * cols) * (low + (top - low) * high + within(random, [-0.08, 0.08]));
            return point(across * cols, up, within(random, face.out));
        });
    }).flat();
    const base = [0.76, 0.5, 0.24].map((share) => point(share * cols, 0, within(random, foot)));
    const faces = mesh([...outline.map(([across, up]) => point(across, up, 0)), ...base], points);
    const mouth = cave
        ? caveOf(random, cave, column, tall, Math.min(...cut.slice(cave.col - 1, cave.col + cave.width + 1)))
        : [];
    return { profile: cut, solid: { wide: cols * column, high: tall, faces: [...facesOf('rock', faces), ...mouth] } };
}

/** A cave's mouth at the foot of a rock `tall` pixels high and `over` rows at least over it: an arch, the rock's
 * thickness round it, and the dark inside. */
function caveOf(
    random: Random,
    { col, width }: NonNullable<Rock['cave']>,
    column: number,
    tall: number,
    over: number
): Faces {
    const [left, wide] = [(col - 1) * column, (width + 2) * column];
    const high = Math.min(within(random, CAVE.high), over * GRID.line - CAVE.over);
    const [shoulder, top] = [CAVE.shoulder, CAVE.top];
    const thick = within(random, CAVE.thick);
    const arch: Point[] = [
        [0, 0, 0],
        near(random, [shoulder[0], shoulder[1], 0], CAVE.stray),
        near(random, [top[0], top[1], 0], CAVE.stray),
        near(random, [1 - top[0], top[1], 0], CAVE.stray),
        near(random, [1 - shoulder[0], shoulder[1], 0], CAVE.stray),
        [1, 0, 0]
    ];
    // The arch `share` as large round the middle of its foot, `out` toward the viewer
    const ringOf = (share: number, out: number) =>
        arch.map(([across, up]): Point => [
            left + wide * (0.5 + (across - 0.5) * share),
            tall - high * up * share,
            out
        ]);
    const [edge, inside] = [ringOf(1, CAVE.deep), ringOf(thick, 0)];
    const walls = edge.slice(1).flatMap((to, at) => quad(edge[at]!, to, inside[at + 1]!, inside[at]!));
    return [...facesOf('rock', walls), ...facesOf('cave', [inside])];
}

/** A stalk of kelp: how far apart its leaves are, in pixels, one side then the other; how thick it is at its foot; how
 * far it winds, over how many leaves a turn; how long the lowest leaf is, how much shorter the highest, a share of it,
 * how wide each for its length, how far it leans from upright, in radians; how often one is missing. */
const KELP = {
    apart: [11, 15],
    thick: [1.2, 1.8],
    winds: { far: [1.4, 3.6], each: [0.6, 1.05] },
    leaf: { long: [11, 16], shorter: [0.25, 0.5], wide: [0.17, 0.24], lean: [0.42, 1.02] },
    missing: 0.08
} as const;

/** A stalk of kelp `high` pixels high, a leaf at each bend, in the colour of what stands near or farther back. */
export function kelp(random: Random, high: number, isFar: boolean): Model {
    const { apart, thick, winds, leaf } = KELP;
    const count = Math.max(3, Math.round(high / within(random, apart)));
    const [far, each, from] = [within(random, winds.far), within(random, winds.each), random() * 2 * Math.PI];
    const [long, shorter, foot] = [within(random, leaf.long), within(random, leaf.shorter), within(random, thick)];
    const side = random() < 0.5 ? 1 : -1;
    const line = Array.from({ length: count + 1 }, (_, at): Place => {
        const share = at / count;
        // From its foot, winding farther and farther
        return [Math.sin(from + at * each) * far * Math.min(1, 2 * share), -share * high];
    });
    const leaves = line.slice(1).flatMap(([x, y], at) => {
        if (at < count - 1 && random() < KELP.missing) return [];
        const way = at % 2 ? side : -side;
        const reach = long * (1 - (shorter * (at + 1)) / count) * within(random, [0.85, 1.1]);
        const lean = within(random, leaf.lean);
        const leafAt = (share: number) => upFrom([x, y], way * lean, reach * share);
        const wide = reach * within(random, leaf.wide);
        // The last one goes on from the stalk's tip
        return limb([[x, y], leafAt(0.42), leafAt(1)], [0.4, wide, 0.1]);
    });
    const stem = limb(
        line,
        line.map((_, at) => foot * (1 - (0.65 * at) / count))
    );
    return { poses: [rooted(facesOf(isFar ? 'farLeaf' : 'leaf', [...leaves, ...stem]))], facing: 'front' };
}

/** Grass: its blades, by size, as many as in characters; how high its middle ones are, by size, in pixels, and how
 * much shorter one may be; how far they fan out either side, in radians, and how far each bends on the way up; how far
 * apart they stand, how thick they are at the foot. */
const GRASS = {
    blades: [3, 7],
    high: [20, 34],
    shorter: [0.6, 1],
    fan: [0.45, 0.8],
    bend: [0.15, 0.55],
    apart: [1.6, 2.6],
    thick: [1.1, 1.7]
} as const;

/** A tuft of seagrass: blades fanned out from one foot, each bent its own way outward. */
export function grass(random: Random, size: number): Model {
    const { blades, high, shorter, fan, bend, apart, thick } = GRASS;
    const bySize = ([least, most]: readonly [number, number]) => least + (most - least) * size;
    const count = Math.max(blades[0], Math.round(bySize(blades) + within(random, [-0.5, 0.5])));
    const [tall, spread, between] = [
        bySize(high) * within(random, [0.9, 1.15]),
        within(random, fan),
        within(random, apart)
    ];
    const shapes = Array.from({ length: count }, (_, at) => {
        // From -1, the leftmost, to 1
        const aside = (2 * at) / (count - 1) - 1;
        const angle = aside * spread + within(random, [-0.12, 0.12]);
        const long = tall * within(random, shorter) * (1 - 0.2 * Math.abs(aside));
        const bent = angle + (aside === 0 ? (random() < 0.5 ? -1 : 1) : Math.sign(aside)) * within(random, bend);
        const foot = (aside * between * count) / 2;
        const half = upFrom([foot, 0], angle, long * 0.55);
        const wide = within(random, thick);
        return limb([[foot, 0], half, upFrom(half, bent, long * 0.45)], [wide, wide * 0.85, 0.12]);
    });
    return framed([facesOf('leaf', shapes.flat())], 'front');
}
