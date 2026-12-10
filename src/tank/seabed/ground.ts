// The sand the seabed's pieces lie on (docs/adr/0028-the-seabed-is-drawn-at-random.md): a grid of characters with the
// dunes' surface line and grains under it, and the rules for laying a piece down. A piece settles on a patch of sand
// levelled under it, never on a slope, so it neither hangs in the water nor sinks unevenly. Rows count up from the
// grid's foot. Pure: no page.
import { clamp } from '../sim.ts';
import { blank, space } from './grid.ts';
import type { Cell, Sprite } from './grid.ts';
import { edge } from './pieces.ts';

type Random = () => number;

export interface Ground {
    /** The characters, top row first. */
    grid: Sprite;
    /** The sand's height at each column, in rows from the foot, fractions included: the solid sand's top. */
    level: number[];
    /** The row of the sand line at a column (any column: those off the grid take the nearest edge's). */
    surface(col: number): number;
    /** The highest thing drawn over `width` columns from `col`: sand, a rock or what stands on it. */
    highest(col: number, width: number): number;
    /** Draws `sprite` with its bottom row on `row`. Between each line's first and last character it hides what lies
     * behind, but for the sand line under its water; a cell under the sand line stays sand, unless `buried` lets it through. */
    stamp(sprite: Sprite, col: number, row: number, buried?: boolean): void;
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

/** Sand `cols` wide and `rows` high, its dunes a long swell and a shorter one, drawn with `random`. */
export function createGround(cols: number, rows: number, random: Random): Ground {
    const grid = blank(rows, cols);
    const long = { k: (2 * Math.PI) / (120 + random() * 80), phase: random() * 7 };
    const short = { k: (2 * Math.PI) / (35 + random() * 25), phase: random() * 7 };
    const swell = 0.9 + random() * 0.7;
    const level = Array.from(
        { length: cols },
        (_, col) =>
            2.2 +
            swell +
            swell * Math.sin(col * long.k + long.phase) +
            0.3 * swell * Math.sin(col * short.k + short.phase)
    );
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
        const [from, to] = [surface(x), Math.floor(height)].toSorted((a, b) => a - b);
        for (let row = from!; row <= to!; row++) put(row, x, space());
        level[x] = height;
        top[x] = Math.floor(height);
        put(Math.floor(height), x, sandLine(x));
    };

    for (let col = 0; col < cols; col++) {
        const line = surface(col);
        put(line, col, sandLine(col));
        // Grains, fewer near the surface
        for (let row = 0; row < line; row++)
            if (random() < 0.1 + 0.1 * (line - row)) put(row, col, { ch: random() < 0.75 ? '.' : ':', cls: 'grain' });
    }

    return {
        grid,
        level,
        surface,
        highest: (col, width) => Math.max(...span(col, width).map((j) => top[at(j)]!)),
        stamp(sprite, col, row, buried = false) {
            sprite.forEach((line, i) => {
                const y = row + sprite.length - 1 - i;
                const first = line.findIndex((cell) => cell.ch !== ' ');
                if (first < 0) return;
                const last = line.findLastIndex((cell) => cell.ch !== ' ');
                for (let j = first; j <= last; j++) {
                    const x = col + j;
                    if (x < 0 || x >= cols || (!buried && y < surface(x))) continue;
                    // Water in a piece never cuts the sand line: a space of no class
                    if (line[j]!.ch === ' ' && !line[j]!.cls && y <= surface(x)) continue;
                    put(y, x, line[j]!);
                    if (line[j]!.ch !== ' ') top[x] = Math.max(top[x]!, y);
                }
            });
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
