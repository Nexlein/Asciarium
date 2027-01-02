// The tank's own pixel motifs (docs/adr/0032-ascii-and-pixel-art-mixed.md): the pixel twins of a bubble, of its pop,
// of a speck of snow, of a crumb of food, of a shred of weed and of a star, each standing in its character's place.
// Their letters name tones (TONES in rows.ts), so they take the colour their character would. The seabed's motifs are
// its own (src/tank/seabed/motifs.ts), and the weather's (weather.ts). Pure: no page.
import { drawCount, drawOne, drawUpTo } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { PIXEL, clear, drawn } from './rows.ts';
import type { Rows } from './rows.ts';

/** A bubble's line, in CSS pixels: the height of its character (.bubble in src/styles/tank/creatures.css). */
export const BUBBLE_LINE = 13;

/** How many pixels round a bubble grows at most: as tall as its character, to the nearest pixel, so it keeps as
 * clear of the bar's controls as the character does (src/tank/screen/measure.ts). */
const BUBBLE_MOST = Math.round((BUBBLE_LINE / PIXEL - 1) / 2);

/** How often a speck of snow is one pixel, and two side by side, from 0 to 1; the rest are two, one over the other. */
const SPECK = { one: 0.7, wide: 0.15 } as const;

/** A crumb of food: how many pixels it grows past its first, and how often each of them is darker, from 0 to 1. */
const CRUMB = { more: [0, 3], dark: 0.25 } as const;

/** A speck of snow: a pixel, now and then two. */
export function speck(random: Random): Rows {
    const kind = random();
    return kind < SPECK.one ? ['o'] : kind < SPECK.one + SPECK.wide ? ['oo'] : ['o', 'o'];
}

/** A bubble `radius` pixels round its middle, BUBBLE_MOST at most: its rim, lit at the top left; at none, one
 * pixel. */
export function bubble(radius: number): Rows {
    if (radius > BUBBLE_MOST) return bubble(BUBBLE_MOST);
    if (radius < 1) return ['o'];
    const wide = 2 * radius + 1;
    return drawn(wide, wide, (x, y) => {
        const away = Math.hypot(x - radius, y - radius);
        if (Math.abs(away - radius) > 0.5) return '.';
        return x < radius && y < radius && x + y >= radius - 1 ? 'l' : 'o';
    });
}

/** A bubble popped: sparks round where it was, five pixels across, straight or slanted. */
export function pop(random: Random): Rows {
    const slanted = random() < 0.5;
    return drawn(5, 5, (x, y) => {
        const dx = Math.abs(x - 2);
        const dy = Math.abs(y - 2);
        if (dx + dy === 0) return '.';
        const ray = slanted ? dx === dy : dx === 0 || dy === 0;
        return ray ? (dx + dy > 2 || (!slanted && dx + dy === 2) ? 'l' : 'o') : '.';
    });
}

/** The four sides a crumb's pixel grows on. */
const SIDES = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1]
] as const;

/** A crumb of food (docs/adr/0038-feeding-the-fish.md): one to four pixels, three across at most, each grown beside
 * one already there, now and then one darker; its empty rows and columns cut. */
export function crumb(random: Random): Rows {
    const grid = clear(3, 3);
    const lit: [readonly [number, number], ...(readonly [number, number])[]] = [[1, 1]];
    grid[1]![1] = 'o';
    for (let more = drawCount(random, CRUMB.more); more > 0; more--) {
        const [x, y] = drawOne(random, lit);
        const beside = SIDES.map(([dx, dy]) => [x + dx, y + dy] as const).filter(([u, v]) => grid[v]?.[u] === '.');
        const next = drawOne(random, beside);
        if (!next) continue;
        grid[next[1]]![next[0]] = 'o';
        lit.push(next);
    }
    for (const [x, y] of lit) if (random() < CRUMB.dark) grid[y]![x] = 'd';
    const rows = grid.filter((row) => row.includes('o') || row.includes('d'));
    const columns = [0, 1, 2].filter((x) => rows.some((row) => row[x] !== '.'));
    return rows.map((row) => columns.map((x) => row[x]).join(''));
}

/** A shred of weed: how many pixels long, how often it goes on a row up or down, and how often a pixel is darker, from
 * 0 to 1. */
const SHRED = { long: [3, 6], bends: 0.55, dark: 0.35 } as const;

/** A shred of weed a current carries: a thin line that winds. */
export function shred(random: Random): Rows {
    const long = drawCount(random, SHRED.long);
    let row = 0;
    const steps = Array.from({ length: long }, () => {
        if (random() < SHRED.bends) row += random() < 0.5 ? -1 : 1;
        return row;
    });
    const top = Math.min(...steps);
    return drawn(long, Math.max(...steps) - top + 1, (x, y) =>
        steps[x]! - top === y ? (random() < SHRED.dark ? 'd' : 'o') : '.'
    );
}

/** A star about `radius` CSS pixels round, a point at the least. */
export const starRound = (random: Random, radius: number): Rows => star(random, Math.round(radius / PIXEL - 0.5));

/** A star whose arms reach `arms` pixels, none for a point: straight, slanted or, on a large one, both, the slanted
 * ones shorter; its middle lit. */
export function star(random: Random, arms: number): Rows {
    const kind = drawUpTo(random, Math.min(arms, 2));
    return drawn(2 * arms + 1, 2 * arms + 1, (x, y) => {
        const [dx, dy] = [Math.abs(x - arms), Math.abs(y - arms)];
        if (dx + dy === 0) return 'l';
        const isStraight = kind !== 1 && (dx === 0 || dy === 0);
        const isSlanted = kind > 0 && dx === dy && (kind === 1 || 2 * dx <= arms);
        return isStraight || isSlanted ? 'o' : '.';
    });
}
