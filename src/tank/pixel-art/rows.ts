// Pixel art as rows of letters, top first, '.' clear: what the seabed's figures (src/tank/seabed/pixels.ts), its
// motifs (src/tank/seabed/motifs.ts) and the tank's own (motifs.ts here) are drawn as, and svg.ts puts in the page.
// Pure: no page.

/** A drawing: rows of letters, top first, '.' clear. */
export type Rows = readonly string[];

/** Colours by letter, as CSS colours. */
export type Palette = Readonly<Record<string, string>>;

/** A drawing in its colours, ready to put in the page. */
export interface Pixels {
    rows: Rows;
    palette: Palette;
}

/** The tones a motif's letters name: in the colour of the character it stands for, lighter, darker, or an
 * anemone's tip colour; '.' clear. */
export const TONES = { o: 'colour', l: 'light', d: 'dark', t: 'tip' } as const;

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
