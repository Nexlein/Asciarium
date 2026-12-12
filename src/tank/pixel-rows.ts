// Pixel drawings as rows of letters, top first, '.' clear: the shape the seabed's figures
// (src/tank/seabed/pixels.ts) and the motifs (src/tank/motifs.ts) share, and src/tank/pixel-svg.ts draws.
// Pure: no page.

/** A drawing: rows of palette letters, top first, '.' clear. */
export type Rows = readonly string[];

/** A pixel's side, in CSS pixels. */
export const PIXEL = 2;

/** Rows `wide` pixels by `high`, each pixel's letter from `at`. */
export function drawn(wide: number, high: number, at: (x: number, y: number) => string): Rows {
    return Array.from({ length: high }, (_row, y) => Array.from({ length: wide }, (_column, x) => at(x, y)).join(''));
}

/** A clear drawing `wide` pixels by `high` to paint pixel by pixel, then join into rows. */
export function clear(wide: number, high: number): string[][] {
    return Array.from({ length: high }, () => Array.from({ length: wide }, () => '.'));
}
