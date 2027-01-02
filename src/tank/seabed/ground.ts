// The sand the seabed's pieces lie on (docs/adr/0028-the-seabed-is-drawn-at-random.md): a grid of characters with the
// sand's surface line and grains under it, and the rules for laying a piece down. A piece settles on a patch of sand
// levelled under it, never on a slope, so it neither hangs in the water nor sinks unevenly. Rows count up from the
// grid's foot. Pure: no page.
import { clamp } from '../world/geometry.ts';
import { drawOne, within } from '../world/chance.ts';
import type { Random, Range } from '../world/chance.ts';
import type { Budget } from './budget.ts';
import { blank, edge, space } from './grid.ts';
import type { Cell, Sprite } from './grid.ts';

export interface Ground {
    /** The characters, top row first. */
    grid: Sprite;
    /** The sand's height at each column, in rows from the foot, fractions included: the solid sand's top. */
    level: number[];
    /** The row of the sand line at a column (any column: those off the grid take the nearest edge's). */
    surface(col: number): number;
    /** The highest thing drawn over `width` columns from `col`: sand, a rock or what stands on it. */
    highest(col: number, width: number): number;
    /** Draws `sprite` with its bottom row on `row`. From the first to the last cell of each line that is not water (a
     * character, or a blank with a class: what is drawn apart from the grid) it hides what lies behind, but for the
     * sand line under its water; a cell under the sand line stays sand, unless `buried` lets it through. */
    stamp(sprite: Sprite, col: number, row: number, buried?: boolean): void;
    /** Something drawn apart from the grid stands over `width` columns from `col`, its top in this row: what comes
     * after keeps clear of it as of what is stamped. */
    cover(col: number, width: number, row: number): void;
    /** Levels the sand under `width` columns from `col` to their mean height, the sand either side easing back to the
     * dunes; a piece then stands there. Leaves what already stands, and the sand under it, as it is. */
    settle(col: number, width: number): void;
}

/** The columns from `col`, `width` of them, one at least. */
function span(col: number, width: number): number[] {
    return Array.from({ length: Math.max(1, width) }, (_, j) => col + j);
}

/** How many columns either side of a levelled patch ease back to the dunes. */
const RAMP = 4;

/** The ranges each kind of sand is drawn within, in rows unless said: a swell's height either way, a wave's length
 * and a bank's or a hollow's width in columns, its middle as a share of the floor's width, how far it lifts a wave's
 * crest over the swell; the far dunes' too, and how high their short wave rises and falls over their long one, the
 * same on every floor (`ripple`). Every wave starts anywhere in its `phase`, in radians. */
const SAND = {
    phase: [0, 7],
    swell: { wave: [110, 220] },
    dunes: { swell: [0.5, 2], wave: [25, 65], lift: [0.15, 0.5] },
    ripples: { swell: [0.2, 1], wave: [6, 16], lift: [0.25, 0.7] },
    bank: { swell: [0, 0.6], at: [0.25, 0.75], wide: [5, 22], rise: [1, 3.5] },
    hollow: { swell: [0, 0.6], at: [0.25, 0.75], wide: [8, 30], deep: [1, 3.2] },
    far: { long: [130, 230], short: [45, 80], base: [2.6, 3.8], swell: [1.6, 3], ripple: 0.7 }
} as const satisfies Record<string, Range | Record<string, Range | number>>;

/** The grains under the sand line: a dot at this share of the draws, else a colon. */
const DOT = 0.75;

/** The sand's height at a column, in rows from the grid's foot. */
type Profile = (col: number) => number;
/** A kind of sand: its profile across a floor `cols` wide, drawn with `random`. */
type Shape = (random: Random, cols: number) => Profile;

/** A slow swell across the floor, `swell` rows either way. */
function swellOf(random: Random, swell: number): Profile {
    const k = (2 * Math.PI) / within(random, SAND.swell.wave);
    const phase = within(random, SAND.phase);
    return (col) => swell * Math.sin(col * k + phase);
}

/** Dunes: a long swell and a shorter one over it. */
function dunes(random: Random): Profile {
    const swell = within(random, SAND.dunes.swell);
    const long = swellOf(random, swell);
    const short = {
        k: (2 * Math.PI) / within(random, SAND.dunes.wave),
        lift: within(random, SAND.dunes.lift),
        phase: within(random, SAND.phase)
    };
    return (col) => swell + long(col) + short.lift * swell * Math.sin(col * short.k + short.phase);
}

/** Ripples: small even waves the current left, over a gentle swell. */
function ripples(random: Random): Profile {
    const long = swellOf(random, within(random, SAND.ripples.swell));
    const k = (2 * Math.PI) / within(random, SAND.ripples.wave);
    const lift = within(random, SAND.ripples.lift);
    const phase = within(random, SAND.phase);
    return (col) => 1 + long(col) + lift * Math.sin(col * k + phase);
}

/** A bank: the sand rises in one slope to a higher shelf, on one side or the other. */
function bank(random: Random, cols: number): Profile {
    const long = swellOf(random, within(random, SAND.bank.swell));
    const at = cols * within(random, SAND.bank.at);
    const wide = within(random, SAND.bank.wide);
    const rise = (random() < 0.5 ? -1 : 1) * within(random, SAND.bank.rise);
    return (col) => 1.5 + long(col) + rise * (0.5 + 0.5 * Math.tanh((col - at) / wide));
}

/** A hollow: the sand dips between two rims. */
function hollow(random: Random, cols: number): Profile {
    const long = swellOf(random, within(random, SAND.hollow.swell));
    const at = cols * within(random, SAND.hollow.at);
    const wide = within(random, SAND.hollow.wide);
    const deep = within(random, SAND.hollow.deep);
    return (col) => 1 + deep + long(col) - deep * Math.exp(-(((col - at) / wide) ** 2));
}

/** The kinds of sand a floor may lie on, one drawn for each: its shape over a base height of its own. Each draws how
 * high, how wide and how deep it is, so no two floors of a kind are alike. */
const SHAPES: readonly [Shape, ...Shape[]] = [dunes, ripples, bank, hollow];

/** How high the sand lies, in rows from the grid's foot: the lowest a floor's base may be, and the highest its sand. */
const HEIGHT = { base: [1.2, 2.8], highest: 7 } as const;

/** Whether a piece shows the water through: a space of no class. */
const isWater = ({ ch, cls }: Cell) => ch === ' ' && !cls;

/** Sand `cols` wide and `rows` high, of a kind drawn with `random` (SHAPES), over a base height drawn too, its
 * `grains` as the budget has them. */
export function createGround(cols: number, rows: number, random: Random, grains: Budget['grains']['sand']): Ground {
    const grid = blank(rows, cols);
    const shape = drawOne(random, SHAPES)(random, cols);
    const base = within(random, HEIGHT.base);
    const level = Array.from({ length: cols }, (_, col) => clamp(base + shape(col), 1, HEIGHT.highest));
    // The highest thing drawn at each column, and those whose sand something stands on
    const top = level.map(Math.floor);
    const held = level.map(() => false);
    const at = (col: number) => clamp(Math.round(col), 0, cols - 1);
    const surface = (col: number) => Math.floor(level[at(col)]!);
    const put = (row: number, col: number, cell: Cell) => {
        if (row >= 0 && row < rows && col >= 0 && col < cols) grid[rows - 1 - row]![col] = cell;
    };
    const sandLine = (col: number) => ({ ch: edge(level[col]! - Math.floor(level[col]!)), cls: 'sand' });
    // Sand nothing stands on, nor under
    const free = (x: number) => x >= 0 && x < cols && !held[x] && top[x]! <= surface(x);
    // The sand at a column moved to a new height, its line with it
    const reshape = (x: number, height: number) => {
        const [now, next] = [surface(x), Math.floor(height)];
        for (let row = Math.min(now, next), to = Math.max(now, next); row <= to; row++) put(row, x, space());
        level[x] = height;
        top[x] = Math.floor(height);
        put(Math.floor(height), x, sandLine(x));
    };

    for (let col = 0; col < cols; col++) {
        const line = surface(col);
        put(line, col, sandLine(col));
        // Grains, fewer near the surface
        for (let row = 0; row < line; row++)
            if (random() < grains.from + grains.deeper * (line - row))
                put(row, col, { ch: random() < DOT ? '.' : ':', cls: '' });
    }

    return {
        grid,
        level,
        surface,
        highest: (col, width) => Math.max(...span(col, width).map((j) => top[at(j)]!)),
        stamp(sprite, col, row, buried = false) {
            sprite.forEach((line, i) => {
                const y = row + sprite.length - 1 - i;
                const first = line.findIndex((cell) => !isWater(cell));
                if (first < 0) return;
                const last = line.findLastIndex((cell) => !isWater(cell));
                for (let j = first; j <= last; j++) {
                    const x = col + j;
                    if (x < 0 || x >= cols || (!buried && y < surface(x))) continue;
                    // Water in a piece never cuts the sand line
                    if (isWater(line[j]!) && y <= surface(x)) continue;
                    put(y, x, line[j]!);
                    if (!isWater(line[j]!)) top[x] = Math.max(top[x]!, y);
                }
            });
        },
        cover(col, width, row) {
            for (const x of span(col, width)) if (x >= 0 && x < cols) top[x] = Math.max(top[x]!, row);
        },
        settle(col, width) {
            const patch = span(col, width).filter(free);
            if (patch.length === 0) return;
            // A whole row, its line at the row's foot: `_`, the line running on under what stands there
            const flat = Math.round(patch.reduce((sum, x) => sum + level[x]!, 0) / patch.length);
            for (const x of patch) {
                reshape(x, flat);
                held[x] = true;
            }
            for (let j = 1; j <= RAMP; j++)
                for (const x of [col - j, col + width - 1 + j])
                    if (free(x)) reshape(x, flat + ((level[x]! - flat) * j) / (RAMP + 1));
        }
    };
}

/** The far dunes: a slower swell, higher, behind everything, as high and as deep as drawn. */
export function farDunes(cols: number, random: Random): number[] {
    const { far } = SAND;
    const long = { k: (2 * Math.PI) / within(random, far.long), phase: within(random, SAND.phase) };
    const short = { k: (2 * Math.PI) / within(random, far.short), phase: within(random, SAND.phase) };
    const base = within(random, far.base);
    const swell = within(random, far.swell);
    return Array.from(
        { length: cols },
        (_, col) =>
            base + swell * Math.sin(col * long.k + long.phase) + far.ripple * Math.sin(col * short.k + short.phase)
    );
}
