// Where the seabed's figures in pixels are drawn: a sheet of pixels by where they lie, and what is done on it, an
// outline round what it holds, a mirror, a coil, a pose over another, the whole cut to its box at the end. Pure: no
// page.
import { mapAll } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import { drawn } from '../../pixel-art/rows.ts';
import type { Rows } from '../../pixel-art/rows.ts';

/** Pixels as drawn, by where they lie, a letter at each: where the figure's box falls comes after (`framed`). */
export type Sheet = Map<string, string>;

/** A pixel's key in a sheet. */
export function spot(x: number, y: number): string {
    return `${x} ${y}`;
}

/** Where a pixel lies, from its key. */
export function where(key: string): [number, number] {
    const [x, y] = key.split(' ').map(Number);
    return [x!, y!];
}

/** The four pixels across from one: right, left, under and over. */
const ACROSS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
] as const;

/** The eight pixels round one, its corners too. */
export const AROUND = [...ACROSS, [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** The sheet with an outline round what it holds: every clear pixel beside one, across, or as `beside` has it, lit
 * `o`. */
export function ring(sheet: Sheet, beside: typeof ACROSS | typeof AROUND = ACROSS): Sheet {
    const out = new Map(sheet);
    for (const key of sheet.keys()) {
        const [x, y] = where(key);
        for (const [dx, dy] of beside) if (!out.has(spot(x + dx, y + dy))) out.set(spot(x + dx, y + dy), 'o');
    }
    return out;
}

/** The pixels within a box where `inside` says, each lit as `letter` says. */
export function painted(
    sheet: Sheet,
    [left, top, right, bottom]: [number, number, number, number],
    inside: (x: number, y: number) => boolean,
    letter: (x: number, y: number) => string
): Sheet {
    for (let y = top; y <= bottom; y++)
        for (let x = left; x <= right; x++) if (inside(x, y)) sheet.set(spot(x, y), letter(x, y));
    return sheet;
}

/** The sheet with each pixel mirrored across the column `axis` is drawn about (half columns for an even width). */
export function mirrored(sheet: Sheet, axis: number): Sheet {
    const out = new Map(sheet);
    for (const [key, letter] of sheet) {
        const [x, y] = where(key);
        out.set(spot(2 * axis - x, y), letter);
    }
    return out;
}

/** The poses as rows in the one box round all of them: the same size, each in place over the others. */
export function framed(sheets: readonly [Sheet, ...Sheet[]]): [Rows, ...Rows[]] {
    const points = sheets.flatMap((sheet) => [...sheet.keys()].map(where));
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    const [wide, high] = [Math.max(...xs) - left + 1, Math.max(...ys) - top + 1];
    return mapAll(sheets, (sheet) => drawn(wide, high, (x, y) => sheet.get(spot(x + left, y + top)) ?? '.'));
}

/** A sheet moved by `dx`, `dy`. */
export function moved(sheet: Sheet, dx: number, dy: number): Sheet {
    return new Map([...sheet].map(([key, letter]) => [spot(where(key)[0] + dx, where(key)[1] + dy), letter]));
}

/** `top` drawn over `under`: where both have a pixel, `top`'s. */
export function over(under: Sheet, top: Sheet): Sheet {
    return new Map([...under, ...top]);
}

/** A coiled shell `wide` by `high`, its box from 0, 0: its outline, a coil from its middle out to it, `pitch` pixels
 * a turn, started at an angle drawn, lit at its top left, shaded the rest. */
export function coil(random: Random, wide: number, high: number, pitch: number): Sheet {
    const [cx, cy] = [(wide - 1) / 2, (high - 1) / 2];
    const inside = (x: number, y: number) => ((x - cx) / (wide / 2)) ** 2 + ((y - cy) / (high / 2)) ** 2 <= 1;
    const sheet: Sheet = new Map();
    painted(sheet, [0, 0, wide - 1, high - 1], inside, (x, y) => {
        if (ACROSS.some(([dx, dy]) => !inside(x + dx, y + dy))) return 'o';
        return (x - cx) / wide + (y - cy) / high < -0.15 ? 'l' : 's';
    });
    // The coil, from the middle out to the outline, its turns `pitch` apart
    const reach = Math.min(wide, high) / 2 - 1;
    const turns = (reach / pitch) * 2 * Math.PI;
    const start = random() * 2 * Math.PI;
    for (let angle = 0; angle <= turns; angle += 0.05) {
        const share = angle / turns;
        const x = Math.round(cx + share * (wide / 2 - 1) * Math.cos(start + angle));
        const y = Math.round(cy + share * (high / 2 - 1) * Math.sin(start + angle));
        if (sheet.has(spot(x, y))) sheet.set(spot(x, y), 'o');
    }
    return sheet;
}
