// Chance for the whole tank: a seeded generator, so one seed gives one tank, and the few ways it is drawn from.
// Pure: no page.

/** mulberry32: a seeded generator of numbers from 0 to 1, so one seed gives one path. */
export function seeded(seed: number): () => number {
    let state = seed | 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let n = Math.imul(state ^ (state >>> 15), 1 | state);
        n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
        return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
    };
}

/** A source of numbers from 0 to 1, as Math.random or a seeded sequence. */
export type Random = () => number;

/** A number from `low` to `high`, drawn. */
export function between(random: () => number, low: number, high: number): number {
    return low + random() * (high - low);
}

/** A range a number is drawn within, its least and its most: the one shape of a range in the tank. */
export type Range = readonly [least: number, most: number];

/** A number drawn within a range. */
export function within(random: () => number, [least, most]: Range): number {
    return between(random, least, most);
}

/** A number rounded to the nearest whole, halves away from 0, so ends round alike either side of it. */
const whole = (end: number) => Math.sign(end) * Math.round(Math.abs(end));

/** A whole number drawn within a range of whole ends, each as likely, the ends too (no `Math.round` of a draw, which
 * makes each end half as likely as the numbers between). Ends that are not whole round, halves away from 0; a range
 * whose most falls short of its least gives its least. One draw, as `within`. */
export function drawCount(random: () => number, [least, most]: Range): number {
    const low = whole(least);
    return low + drawUpTo(random, Math.max(0, whole(most) - low));
}

/** A whole number near a draw within a range whose ends a size or a share scales, so are not whole: each as likely as
 * the part of the range nearest it, so an end barely reached comes as rarely as it is reached. A range of whole ends
 * draws with `drawCount`. */
export function drawNear(random: () => number, range: Range): number {
    return Math.round(within(random, range));
}

/** One entry of a list that is not empty, each as likely as its `weight`, drawn with `random`. */
export function drawWeighted<T extends { weight: number }>(random: () => number, list: readonly T[]): T {
    let left = random() * list.reduce((sum, { weight }) => sum + weight, 0);
    for (const entry of list) {
        if (left < entry.weight) return entry;
        left -= entry.weight;
    }
    return list.at(-1)!;
}

/** A whole number from 0 to `max`, drawn with `random`: an index, or a hue. */
export function drawUpTo(random: () => number, max: number): number {
    return Math.floor(random() * (max + 1));
}

/** A seed, drawn with `random`: what it starts is drawn again the same. */
export const drawSeed = (random: () => number): number => drawUpTo(random, 2 ** 31);

/** One entry of a list, drawn with `random` (below 1, as `Math.random`): none from an empty one. */
export function drawOne<T>(random: () => number, list: readonly [T, ...T[]]): T;
export function drawOne<T>(random: () => number, list: readonly T[]): T | undefined;
export function drawOne<T>(random: () => number, list: readonly T[]): T | undefined {
    return list[drawUpTo(random, list.length - 1)];
}

/** A list that is not empty, each entry made into another: a list that is not empty either, which `.map` keeps but
 * does not type, so `drawOne` draws from it with no `!`. */
export function mapAll<L extends readonly [unknown, ...unknown[]], U>(
    list: L,
    make: (entry: L[number], at: number) => U
): [U, ...U[]] {
    return list.map(make) as [U, ...U[]];
}

/** As many entries of a list as drawn within `count`, each as likely, in the list's order. */
export function drawSome<T>(random: () => number, list: readonly T[], count: Range): T[] {
    const kept = new Set(shuffled([...list.keys()], random).slice(0, drawCount(random, count)));
    return list.filter((_, at) => kept.has(at));
}

/** The list in an order drawn with `random`, every order as likely (Fisher-Yates); the list itself unchanged. */
export function shuffled<T>(list: readonly T[], random: () => number): T[] {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = drawUpTo(random, i);
        [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
}
