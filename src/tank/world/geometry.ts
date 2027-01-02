// What the tank's moves and drawings all measure with: a value kept within its range, a place. Pure: no page.

/** A place, across and down, in any unit. */
export type Place = readonly [x: number, y: number];

/** This value kept between `low` and `high`; `low` when there is no room between them. */
export function clamp(value: number, low = 0, high = 1): number {
    return Math.max(low, Math.min(high, value));
}
