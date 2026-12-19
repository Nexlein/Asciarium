// Pixel art as rows of letters, top first, '.' clear: what the seabed's figures (src/tank/seabed/figures.ts), its
// motifs (src/tank/seabed/motifs.ts) and the tank's own (motifs.ts here) are drawn as, svg.ts puts in the page and
// cursors.ts writes as files. Pure: no page.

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
export const TONES: Readonly<Record<string, 'colour' | 'light' | 'dark' | 'tip'>> = {
    o: 'colour',
    l: 'light',
    d: 'dark',
    t: 'tip'
};

/** A pixel's side, in CSS pixels. */
export const PIXEL = 2;

/** Rows `wide` pixels by `high`, each pixel's letter from `at`. */
export function drawn(wide: number, high: number, at: (x: number, y: number) => string): Rows {
    return Array.from({ length: high }, (_row, y) => Array.from({ length: wide }, (_column, x) => at(x, y)).join(''));
}

/** An SVG path per letter of `rows`, a square per pixel, in the order the letters first come: '.' draws nothing. */
export function pathsOf(rows: Rows): Map<string, string> {
    const paths = new Map<string, string>();
    rows.forEach((row, y) =>
        Array.from(row).forEach((letter, x) => {
            if (letter !== '.') paths.set(letter, `${paths.get(letter) ?? ''}M${x} ${y}h1v1h-1z`);
        })
    );
    return paths;
}

/** A clear drawing `wide` pixels by `high` to paint pixel by pixel, then join into rows. */
export function clear(wide: number, high: number): string[][] {
    return Array.from({ length: high }, () => Array.from({ length: wide }, () => '.'));
}
