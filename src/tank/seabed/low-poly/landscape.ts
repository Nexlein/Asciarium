// The seabed's landscape in low poly (docs/adr/0076-low-poly-on-the-seabed.md): a rock with its cave, a stalk of kelp,
// a tuft of grass, each drawn from rules and ranges (docs/adr/0030-the-decor-is-generated-from-rules.md) and as large
// as its characters are (src/tank/seabed/pieces.ts). Pure: no page.
import { facesOf, limb, mesh, quad, upFrom } from '../../low-poly/solids.ts';
import type { Place, Point, Solid } from '../../low-poly/solids.ts';
import { between, within } from '../../world/chance.ts';
import type { Random, Range } from '../../world/chance.ts';
import { GRID } from '../grid.ts';
import { scaled } from '../pieces.ts';
import type { Rock } from '../pieces.ts';
import { framed, rooted } from './model.ts';
import type { Faces, Model } from './model.ts';
import type { Tint } from './tints.ts';

/** How a rock is cut, its places and heights as shares of its own. Its outline's corners: how far apart they are, in
 * columns, the fewest it has, how far off its place each may be, a share of the room between two, and how far off its
 * height. Its face's points, in rows: how many pixels of its height a row takes, how high the first is and the last,
 * how many of them for each corner, how many fewer the last has, how much of the width it leaves on either side, where
 * each stands in its own room, how far off its height it may be, and how far toward the viewer it comes. Its foot's
 * points: where they stand and how far toward the viewer. */
const ROCK = {
    corners: { apart: [2.6, 4.4], fewest: 5, aside: [-0.25, 0.25], stray: [0.92, 1.06] },
    face: {
        row: 26,
        up: [0.24, 0.72],
        per: [0.5, 0.8],
        fewer: 0.4,
        inset: 0.15,
        at: [0.25, 0.75],
        stray: [-0.08, 0.08],
        out: [13, 24]
    },
    foot: { at: [0.76, 0.5, 0.24], out: [4, 8] }
} as const;
/** A cave: how many rows high the rock's corners over it are at least; how high its arch is, in pixels, and how much
 * rock it leaves over it; where the arch's shoulders and its top stand, shares of its width and height, and how far off
 * each may be; how large the dark in it is, a share of it, and how far toward the viewer its edge comes. */
const CAVE = {
    under: 3.3,
    high: [31, 37],
    roof: 5,
    shoulder: [0.05, 0.72],
    top: [0.26, 1],
    stray: 0.035,
    dark: [0.82, 0.88],
    deep: 7
} as const;

type Cave = NonNullable<Rock['cave']>;
/** A corner of an outline, a rock's in columns across and rows up, a cave's in shares of its width and its height. */
type Corner = readonly [across: number, up: number];

/** The columns a cave takes on its rock, its arch's thickness with them. */
const mouthOf = ({ col, width }: Cave) => ({ first: col - 1, cols: width + 2 });

/** A rock's outline, corner to corner from one foot to the other, along the top its characters have, high enough over
 * its cave. */
function outlineOf(random: Random, { profile, cave }: Pick<Rock, 'profile' | 'cave'>): Corner[] {
    const { apart, fewest, aside, stray } = ROCK.corners;
    const mouth = cave && mouthOf(cave);
    const cols = profile.length;
    const count = Math.max(fewest, Math.round(cols / within(random, apart)));
    return Array.from({ length: count + 1 }, (_, at): Corner => {
        if (at % count === 0) return [at && cols, 0];
        const across = ((at + within(random, aside)) / count) * cols;
        const up = profile[Math.floor(across)]! * within(random, stray);
        const isOver = mouth && across > mouth.first - 1 && across < mouth.first + mouth.cols + 1;
        return [across, isOver ? Math.max(CAVE.under, up) : up];
    });
}

/** How high this outline is over a place across it. */
function heightOver(outline: readonly Corner[], across: number): number {
    const next = Math.max(
        1,
        outline.findIndex(([at]) => at >= across)
    );
    const [[from, low], [to, high]] = [outline[next - 1]!, outline[next]!];
    return low + ((high - low) * (across - from)) / (to - from);
}

/** A rock cut in facets, over columns `column` pixels wide: straight from corner to corner of its outline, which its
 * height at each column then follows, so what stands on it, walks over it or rests there does on what is drawn. */
export function cutRock(
    random: Random,
    rock: Pick<Rock, 'profile' | 'cave'>,
    column: number
): { profile: number[]; solid: Solid<Tint> } {
    const cols = rock.profile.length;
    const outline = outlineOf(random, rock);
    const profile = rock.profile.map((_, col) => heightOver(outline, col + 0.5));
    const tall = Math.max(...outline.map(([, up]) => up)) * GRID.line;
    const point = (across: number, up: number, out: number): Point => [across * column, tall - up * GRID.line, out];
    // Its face: rows of points, fewer higher up, each as far up as its share of the rock's height there
    const { face, foot } = ROCK;
    const rows = Math.max(2, Math.round(tall / face.row));
    const points = Array.from({ length: rows }, (_row, row) => {
        const share = row / (rows - 1);
        const room = 1 - 2 * face.inset * share;
        const per = within(random, face.per) * (1 - face.fewer * share);
        const count = Math.max(2, Math.round((outline.length - 1) * per));
        return Array.from({ length: count }, (_, at) => {
            const across = (((at + within(random, face.at)) / count) * room + face.inset * share) * cols;
            const up = scaled(face.up, share) + within(random, face.stray);
            return point(across, heightOver(outline, across) * up, within(random, face.out));
        });
    }).flat();
    const base = foot.at.map((share) => point(share * cols, 0, within(random, foot.out)));
    const faces = mesh([...outline.map(([across, up]) => point(across, up, 0)), ...base], points);
    const mouth = rock.cave ? caveOf(random, rock.cave, column, tall, outline) : [];
    return { profile, solid: { wide: cols * column, high: tall, faces: [...facesOf('rock', faces), ...mouth] } };
}

/** A cave's mouth at the foot of a rock `tall` pixels high, under this outline: an arch, the rock's thickness round it,
 * and the dark inside. */
function caveOf(random: Random, cave: Cave, column: number, tall: number, rock: readonly Corner[]): Faces {
    const { first, cols } = mouthOf(cave);
    const { shoulder, top, stray } = CAVE;
    const off = () => between(random, -stray, stray);
    const arch: Corner[] = [
        [0, 0],
        [shoulder[0] + off(), shoulder[1] + off()],
        [top[0] + off(), top[1] + off()],
        [1 - top[0] + off(), top[1] + off()],
        [1 - shoulder[0] + off(), shoulder[1] + off()],
        [1, 0]
    ];
    // As high as drawn, or as the rock over it lets it be, wherever either bends
    const bends = [...arch.map(([across]) => across), ...rock.map(([across]) => (across - first) / cols)];
    const room = bends
        .filter((at) => at > 0 && at < 1)
        .map((at) => (heightOver(rock, first + at * cols) * GRID.line - CAVE.roof) / heightOver(arch, at));
    const high = Math.min(within(random, CAVE.high), ...room);
    // The arch `share` as large round the middle of its foot, `out` toward the viewer
    const ringOf = (share: number, out: number) =>
        arch.map(([across, up]): Point => [
            (first + cols * (0.5 + (across - 0.5) * share)) * column,
            tall - high * up * share,
            out
        ]);
    const [edge, inside] = [ringOf(1, CAVE.deep), ringOf(within(random, CAVE.dark), 0)];
    const walls = edge.slice(1).flatMap((to, at) => quad(edge[at]!, to, inside[at + 1]!, inside[at]!));
    return [...facesOf('rock', walls), ...facesOf('cave', [inside])];
}

/** A stalk of kelp: how far apart its leaves are, in pixels, one side then the other, and how often one is missing;
 * how thick it is at its foot, and how much of that is gone at its tip; how far it winds either way, and how far on in
 * its turn each leaf stands, in radians. The lowest leaf's length, in pixels, how much shorter the highest is, a share
 * of it, and how far off its length each may be; how wide each is for its length, and where it is widest; how far it
 * leans from upright, in radians. */
const KELP = {
    apart: [11, 15],
    missing: 0.08,
    thick: [1.2, 1.8],
    thinner: 0.65,
    winds: { far: [1.4, 3.6], each: [0.6, 1.05] },
    leaf: {
        long: [11, 16],
        shorter: [0.25, 0.5],
        stray: [0.85, 1.1],
        wide: [0.17, 0.24],
        widest: 0.42,
        lean: [0.42, 1.02]
    }
} as const;

/** A stalk of kelp `high` pixels high, a leaf at each bend, in the colour of what stands near or farther back. */
export function kelp(random: Random, high: number, isFar: boolean): Model {
    const { apart, missing, thick, thinner, winds, leaf } = KELP;
    const count = Math.max(3, Math.round(high / within(random, apart)));
    const [far, each, from] = [within(random, winds.far), within(random, winds.each), random() * 2 * Math.PI];
    const [long, shorter, foot] = [within(random, leaf.long), within(random, leaf.shorter), within(random, thick)];
    const side = random() < 0.5 ? 1 : -1;
    const line = Array.from({ length: count + 1 }, (_, at): Place => {
        const share = at / count;
        // From its foot, winding farther and farther
        return [Math.sin(from + at * each) * far * Math.min(1, 2 * share), -share * high];
    });
    const leaves = line.slice(1).flatMap((bend, at) => {
        // The last one goes on from the stalk's tip
        if (at < count - 1 && random() < missing) return [];
        const reach = long * (1 - (shorter * (at + 1)) / count) * within(random, leaf.stray);
        const lean = (at % 2 ? side : -side) * within(random, leaf.lean);
        const leafAt = (share: number) => upFrom(bend, lean, reach * share);
        return limb([bend, leafAt(leaf.widest), leafAt(1)], [0.4, reach * within(random, leaf.wide), 0.1]);
    });
    const stem = limb(
        line,
        line.map((_, at) => foot * (1 - (thinner * at) / count))
    );
    return { poses: [rooted(facesOf(isFar ? 'farLeaf' : 'leaf', [...leaves, ...stem]))], facing: 'front' };
}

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
    edge: 0.2,
    fan: [0.45, 0.8],
    lean: [-0.12, 0.12],
    bend: [0.15, 0.55],
    bent: 0.55,
    apart: [1.6, 2.6],
    thick: [1.1, 1.7]
} as const satisfies Record<string, Range | number>;

/** A tuft of seagrass: blades fanned out from one foot, each bent its own way outward. */
export function grass(random: Random, size: number): Model {
    const { blades, more, high, stray, shorter, edge, fan, lean, bend, bent, apart, thick } = GRASS;
    const count = Math.max(blades[0], Math.round(scaled(blades, size) + within(random, more)));
    const tall = scaled(high, size) * within(random, stray);
    const [spread, gap] = [within(random, fan), within(random, apart)];
    const shapes = Array.from({ length: count }, (_, at) => {
        // From -1, the leftmost, to 1
        const aside = (2 * at) / (count - 1) - 1;
        const outward = Math.sign(aside) || (random() < 0.5 ? -1 : 1);
        const long = tall * within(random, shorter) * (1 - edge * Math.abs(aside));
        const angle = aside * spread + within(random, lean);
        const foot: Place = [(aside * gap * count) / 2, 0];
        const half = upFrom(foot, angle, long * bent);
        const tip = upFrom(half, angle + outward * within(random, bend), long * (1 - bent));
        const wide = within(random, thick);
        return limb([foot, half, tip], [wide, wide * 0.85, 0.12]);
    });
    return framed([facesOf('leaf', shapes.flat())], 'front');
}
