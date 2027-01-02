// The seabed's landscape in pixels (docs/adr/0085-the-whole-seabed-in-three-styles.md): a rock with its cave, a stalk
// of kelp, a tuft of grass, each drawn from rules and ranges (docs/adr/0030-the-decor-is-generated-from-rules.md) and
// as large as its characters are (src/tank/seabed/pieces.ts). Pure: no page.
import type { Limb } from '../../low-poly/solids.ts';
import { clamp } from '../../world/geometry.ts';
import type { Place } from '../../world/geometry.ts';
import type { Grain, Relief } from '../../low-poly/relief.ts';
import { PIXEL } from '../../pixel-art/rows.ts';
import { drawCount, within } from '../../world/chance.ts';
import type { Random, Range } from '../../world/chance.ts';
import { FITS } from '../grid.ts';
import type { Tint } from '../../low-poly/tints.ts';
import type { Rock } from '../pieces.ts';
import * as plants from '../plants.ts';
import { fineStrokes, foldedStrokes, grown } from './growth.ts';
import type { Growth } from './growth.ts';

/** What a rock is made of, lengths in the pixels of its drawing. */
const ROCK = {
    /** Its outline, off its characters': how far apart its ledges are, how far off each is. */
    ledge: { apart: [4, 9], off: [-1.6, 1.2] },
    /** Its stones: how wide, how high for that, where each has its middle in its own place, how far each leans. */
    stone: { wide: [9, 17], flat: [0.6, 0.85], middle: [0.15, 0.85], lean: [0.2, 0.55] },
    /** The share of the stones side by side with a crack between them, and how wide it is. */
    crack: { share: [0.2, 0.65], wide: [0.8, 1.7] },
    /** How round the whole of it is, and each stone; how far off that every other pixel leans, which mixes two tones.
     */
    round: { whole: [0.35, 0.65], stone: [0.35, 0.7], off: 0.07 }
} as const;

/** The moss on a rock, in the same: how often it grows, how much of the top it leaves bare, how deep it is and how
 * far apart that changes, and how often and how far it hangs lower. */
const MOSS = {
    chance: 0.45,
    bare: [0.25, 0.7],
    deep: [1.5, 4.5],
    apart: [5, 12],
    hangs: { chance: 0.25, by: [1, 3] },
    /** Less than this is none; how its own surface leans, up on top and under below. */
    least: 0.6,
    lean: { aside: [-0.5, 0.5], top: -0.5, under: 0.35, most: 0.9 }
} as const;

/** A cave, in the same: how high the rock over it is at least; how high its mouth is, eyes fit under it, and the
 * least rock over that; how much wider than its characters it is, in columns either side; how square its arch is; how
 * wide the shade round it is. */
const CAVE = { over: 18, high: [15, 18], roof: 3, more: [0.6, 1.1], square: [2, 3.2], rim: 1 } as const;

/** What a pixel of a rock is made of, if it is of this layer: `x` across it, `deep` under its top, `up` over the
 * sand. */
type Layer = (x: number, deep: number, up: number) => Grain<Tint> | undefined;

/** A number for each pixel across, `wide` of them: one drawn every `apart`, straight from each to the next. */
function drawnLine(random: Random, wide: number, apart: Range, draw: () => number): number[] {
    const step = within(random, apart);
    const drawn = Array.from({ length: Math.ceil(wide / step) + 1 }, draw);
    return Array.from({ length: wide }, (_, x) => numberAt(drawn, x / step));
}

/** The number `at` steps along a list, straight from one to the next, and no further than its ends. */
function numberAt(list: readonly number[], at: number): number {
    const from = clamp(Math.floor(at), 0, list.length - 1);
    const to = Math.min(from + 1, list.length - 1);
    return list[from]! + (list[to]! - list[from]!) * Math.max(0, at - from);
}

/** A rock in pixels, over columns `cell` pixels wide on the page: its outline goes along its characters', in ledges,
 * and its height at each column then follows what is drawn, for what stands on it, walks over it or rests there. */
export function carveRock(
    random: Random,
    { profile: rows, cave }: Pick<Rock, 'profile' | 'cave'>,
    cell: number
): { profile: number[]; relief: Relief<Tint> } {
    const wide = Math.round((rows.length * cell) / PIXEL);
    const column = wide / rows.length;
    const { apart, off } = ROCK.ledge;
    const ledges = drawnLine(random, wide, apart, () => within(random, off));
    const mouth = cave && mouthOf(random, cave, column);
    // High enough over its cave, and some rock at its very ends
    const least = (x: number) => (mouth && Math.abs(x + 0.5 - mouth.middle) <= mouth.reach + 1 ? CAVE.over : 1);
    const heights = ledges.map((ledge, x) =>
        Math.max(least(x), Math.round(numberAt(rows, (x + 0.5) / column - 0.5) * FITS.up + ledge))
    );
    const high = Math.max(...heights);
    const stones = stonesOf(random, heights, high);
    const moss = random() < MOSS.chance ? mossOf(random, wide) : undefined;
    const dark = mouth && caveOf(random, mouth, heights);
    const grains = Array.from({ length: wide * high }, (_, at) => {
        const [x, y] = [at % wide, Math.floor(at / wide)];
        const [deep, up] = [y - high + heights[x]!, high - y];
        return deep < 0 ? undefined : (dark?.(x, deep, up) ?? moss?.(x, deep, up) ?? stones(x, deep, up));
    });
    const profile = rows.map((_, col) => heights[Math.floor((col + 0.5) * column)]! / FITS.up);
    return { profile, relief: { wide, high, grains } };
}

/** The stones of a rock this high at each pixel across: rows of them, one in two half a stone further, each with its
 * middle somewhere in its own place. A pixel is of the stone whose middle is nearest, and leans as it does; between
 * two, a crack, or none. */
function stonesOf(random: Random, heights: readonly number[], high: number): Layer {
    const { stone, crack, round } = ROCK;
    const wide = heights.length;
    const across = within(random, stone.wide);
    const down = across * within(random, stone.flat);
    // One more all round: the nearest to a pixel at an edge may be past it
    const [cols, lines] = [Math.ceil(wide / across) + 3, Math.ceil(high / down) + 2];
    const stones = Array.from({ length: cols * lines }, (_, at) => {
        const line = Math.floor(at / cols);
        const [angle, lean] = [random() * 2 * Math.PI, within(random, stone.lean)];
        return {
            x: (at % cols) - 1 + within(random, stone.middle) - (line % 2) / 2,
            y: line - 1 + within(random, stone.middle),
            lean: [Math.cos(angle) * lean, Math.sin(angle) * lean] as const
        };
    });
    const share = within(random, crack.share);
    const cracked = new Map<string, boolean>();
    const isCracked = (one: number, other: number) => {
        const pair = `${Math.min(one, other)} ${Math.max(one, other)}`;
        const drawn = cracked.get(pair) ?? random() < share;
        cracked.set(pair, drawn);
        return drawn;
    };
    const [bulge, dome, seam] = [within(random, round.stone), within(random, round.whole), within(random, crack.wide)];
    return (x, deep, up) => {
        const [atX, atY] = [(x + 0.5) / across, (high - up + 0.5) / down];
        let [first, second, near, next] = [0, 0, Infinity, Infinity];
        // The stones round this place alone: no other's middle is as near
        for (let line = Math.floor(atY); line < Math.floor(atY) + 3; line++) {
            const from = Math.floor(atX + (line % 2) / 2);
            for (let index = line * cols + from; index < line * cols + from + 3; index++) {
                const at = stones[index]!;
                const far = Math.hypot(atX - at.x, atY - at.y);
                if (far < near) [second, next, first, near] = [first, near, index, far];
                else if (far < next) [second, next] = [index, far];
            }
        }
        if ((next - near) * across < seam && isCracked(first, second)) return { tint: 'rock', step: 0 };
        const own = stones[first]!;
        const off = (x + high - up) % 2 ? round.off : -round.off;
        const lean = [((x + 0.5) / wide) * 2 - 1, (deep / heights[x]!) * 1.5 - 0.85];
        return {
            tint: 'rock',
            lean: [
                lean[0]! * dome + own.lean[0] + (atX - own.x) * bulge + off,
                lean[1]! * dome + own.lean[1] + (atY - own.y) * bulge + off
            ]
        };
    };
}

/** The moss on a rock `wide` pixels across, in patches along its top. */
function mossOf(random: Random, wide: number): Layer {
    const { bare, apart, hangs, least, lean } = MOSS;
    const patchy = within(random, bare);
    const covers = drawnLine(random, wide, apart, () => (random() < patchy ? 0 : within(random, MOSS.deep)));
    const falls = covers.map(() => (random() < hangs.chance ? drawCount(random, hangs.by) : 0));
    return (x, deep) => {
        const cover = covers[x]!;
        if (cover < least || deep >= cover + (deep > 0 ? falls[x]! : 0)) return undefined;
        return {
            tint: 'moss',
            lean: [within(random, lean.aside), Math.min(lean.most, lean.top + lean.under * deep)]
        };
    };
}

/** A cave's mouth on a rock whose columns are `column` pixels wide: the middle of its foot across the rock, how far it
 * reaches either side, and how square its arch is. */
function mouthOf(random: Random, { col, width }: NonNullable<Rock['cave']>, column: number) {
    const reach = (width / 2 + within(random, CAVE.more)) * column;
    return { middle: (col + width / 2) * column, reach, square: within(random, CAVE.square) };
}

/** A cave at the foot of a rock this high at each pixel across: its arch, dark, in the shade of its rim. */
function caveOf(
    random: Random,
    { middle, reach, square }: ReturnType<typeof mouthOf>,
    heights: readonly number[]
): Layer {
    const over = Math.min(...heights.slice(Math.floor(middle - reach), Math.ceil(middle + reach)));
    const high = Math.min(drawCount(random, CAVE.high), over - CAVE.roof);
    const isIn = (x: number, up: number, more: number) =>
        Math.abs((x + 0.5 - middle) / (reach + more)) ** square + ((up - 0.5) / (high + more)) ** square <= 1;
    return (x, _deep, up) => {
        if (isIn(x, up, 0)) return { tint: 'cave', step: 3 };
        return isIn(x, up, CAVE.rim) ? { tint: 'rock', step: 1 } : undefined;
    };
}

/** How far each half of a stalk's leaves and stem leans off their fold. */
const FOLD = [0.4, 0.7] as const;
/** How many times as wide as in low poly a leaf, a stem and a blade are, and as long a leaf: a thin one would be a line
 * of loose pixels, a short one a lump. */
const FULL = { leaf: [1.1, 1.7], long: [1.15, 1.45], stem: [1, 1.8], blade: [1, 1.35] } as const;

/** A limb so many times as wide, and as long from where it starts. */
const fuller = ({ line, widths }: Limb, wider: number, longer = 1): Limb => ({
    line: line.map(([x, y]): Place => [
        line[0]![0] + (x - line[0]![0]) * longer,
        line[0]![1] + (y - line[0]![1]) * longer
    ]),
    widths: widths.map((width) => width * wider)
});

/** A stalk of kelp `high` pixels high, in the colour of what stands near or farther back. */
export function kelp(random: Random, high: number, isFar: boolean): Growth {
    const { leaves, stem } = plants.kelp(random, high);
    const [wide, long] = [within(random, FULL.leaf), within(random, FULL.long)];
    const limbs = [...leaves.map((leaf) => fuller(leaf, wide, long)), fuller(stem, within(random, FULL.stem))];
    const [tint, fold] = [isFar ? 'farLeaf' : 'leaf', within(random, FOLD)] as const;
    return grown([limbs.flatMap((limb) => foldedStrokes(tint, limb, fold))], true);
}

/** A tuft of seagrass. */
export function grass(random: Random, size: number): Growth {
    const full = within(random, FULL.blade);
    const blades = plants.grass(random, size).map((blade) => fuller(blade, full));
    return grown([fineStrokes(random, 'leaf', blades)]);
}
