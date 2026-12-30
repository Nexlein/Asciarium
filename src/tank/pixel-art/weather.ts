// The weather at the water's surface in pixels (docs/adr/0082-weather-at-the-surface.md): a ring of rain, a snowflake,
// a floe of ice, their letters tones as the tank's other motifs' (motifs.ts). Apart from them, so only a visit with
// rain or snow loads them (src/tank/draw/surface-view.ts). Pure: no page.
import { drawCount, drawUpTo } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { clear, drawn } from './rows.ts';
import type { Rows } from './rows.ts';

/** A ring on the water: how high it is, as a share of its width, and at most, in pixels either side of its middle. */
const RING = { flat: 0.3, most: 2 } as const;

/** A ring on the water, `radius` pixels to either side, flat as it is seen from under: lit along its far side. */
export function ring(radius: number): Rows {
    const across = Math.max(radius, 2);
    const down = Math.min(Math.round(across * RING.flat), RING.most);
    const grid = clear(2 * across + 1, 2 * down + 1);
    for (let x = 0; x <= 2 * across; x++) {
        const off = Math.round(down * Math.sqrt(1 - ((x - across) / across) ** 2));
        grid[down + off]![x] = 'o';
        grid[down - off]![x] = 'l';
    }
    return grid.map((row) => row.join(''));
}

/** A snowflake: how far its arms reach, in pixels. */
const FLAKE = { arms: [1, 2] } as const;

/** A snowflake: arms straight, slanted, or, on a large one, both, its middle lit. */
export function flake(random: Random): Rows {
    const arms = drawCount(random, FLAKE.arms);
    const kind = drawUpTo(random, arms);
    return drawn(2 * arms + 1, 2 * arms + 1, (x, y) => {
        const [dx, dy] = [Math.abs(x - arms), Math.abs(y - arms)];
        if (dx + dy === 0) return 'l';
        const isStraight = kind !== 1 && (dx === 0 || dy === 0);
        const isSlanted = (kind === 1 && dx === dy) || (kind === 2 && dx === 1 && dy === 1);
        return isStraight || isSlanted ? 'o' : '.';
    });
}

/** A floe: how deep it goes at its sides, in pixels, and how much deeper or less a column goes than the one before;
 * how often one of its pixels under the top catches the light. */
const FLOE = { side: 2, step: [-1, 1], fleck: 0.12 } as const;

/** A floe `wide` pixels by `high`: snow on its top, its foot uneven and in shade, shallow at its sides. */
export function floe(random: Random, wide: number, high: number): Rows {
    let deep: number = FLOE.side;
    const depths = Array.from({ length: wide }, (_, x) => {
        // No deeper than its nearer side allows, a pixel more for each further in
        deep = Math.max(FLOE.side, deep + (deep < high / 2 ? 1 : drawCount(random, FLOE.step)));
        deep = Math.min(deep, high, FLOE.side + x, FLOE.side + wide - 1 - x);
        return deep;
    });
    return drawn(wide, high, (x, y) => {
        const depth = depths[x]!;
        if (y >= depth) return '.';
        if (y === 0) return 'l';
        if (y === depth - 1) return 'd';
        return random() < FLOE.fleck ? 'l' : 'o';
    });
}
