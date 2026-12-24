// The seabed's drawings: characters on a grid, each with the classes that colour it (src/styles/seabed.css) and, for a
// living thing, a hue of its own (docs/adr/0028-the-seabed-is-drawn-at-random.md); now and then a motif in a
// character's place, in pixels (docs/adr/0032-ascii-and-pixel-art-mixed.md) or in low poly
// (docs/adr/0076-low-poly-on-the-seabed.md). Pure: no page, no randomness.
import type { Motif } from '../low-poly/motifs.ts';
import { PIXEL } from '../pixel-art/rows.ts';
import type { Rows } from '../pixel-art/rows.ts';

/** The grid's type: 12 px characters on 12 px rows, so box lines join, its foot this far over its plane's. A column
 * is the mono font's advance wide, 7.2 px by its metrics, which some systems round down to 7 px: the page measures it
 * (src/tank/seabed/seabed.ts). The composer sizes what is drawn against the narrower of that and `narrowest`,
 * so none runs past the columns it takes, whatever font draws them (src/tank/seabed/looks.ts). */
export const GRID = { line: 12, base: 20, narrowest: 7 } as const;

/** How many whole pixels a character's place holds: across the narrowest column, and up a row. */
export const FITS = { across: Math.floor(GRID.narrowest / PIXEL), up: GRID.line / PIXEL } as const;

/** How many pixels the narrowest column spans, a part of one included: where a drawing many columns wide lays its
 * columns' edges. */
export const COLUMN = GRID.narrowest / PIXEL;

/** A drawing that stands in a character's place: rows of pixels, or a low poly motif. */
export type CellMotif = Rows | Motif;

/** One character of a drawing. `cls` names its classes, without their `sb-` prefix, space-separated; `hue`, when set,
 * colours it at the fish's lightness and chroma; a cell marked `tint` takes its piece's hue (tinted() below). A cell
 * with a `motif` draws it in its character's place and colour (src/tank/seabed/motifs.ts, low-poly/motifs.ts): the
 * character still says how many columns it takes. */
export interface Cell {
    ch: string;
    cls: string;
    hue?: number;
    motif?: CellMotif;
}

/** A drawing: rows top first, each the same length. */
export type Sprite = Cell[][];

/** A space: shows what lies behind it. */
export function space(): Cell {
    return { ch: ' ', cls: '' };
}

/** A row with a cell for each character of the text, of these classes; spaces have none. */
function row(text: string, classOf: (ch: string, col: number) => string): Cell[] {
    return Array.from(text, (ch, col) => (ch === ' ' ? space() : { ch, cls: classOf(ch, col) }));
}

/** A drawing of `rows` rows by `cols` columns, all spaces. */
export function blank(rows: number, cols: number): Sprite {
    return Array.from({ length: rows }, () => Array.from({ length: cols }, space));
}

/** A drawing from text, its lines padded to the longest; `classOf` names each character's classes, and spaces have
 * none. */
export function art(text: string, classOf: (ch: string, row: number, col: number) => string): Sprite {
    const lines = text.split('\n');
    const cols = Math.max(...lines.map((line) => line.length));
    return lines.map((line, at) => row(line.padEnd(cols), (ch, col) => classOf(ch, at, col)));
}

/** How many columns a drawing takes. */
export function widthOf(sprite: Sprite): number {
    return Math.max(0, ...sprite.map((line) => line.length));
}

/** The drawing as plain text, one line per row: for the tests, and for reading a drawing in a terminal. */
export function textOf(sprite: Sprite): string {
    return sprite.map((line) => line.map((cell) => cell.ch).join('')).join('\n');
}

/** Whether a cell is of this class, among the classes it lists. */
export function hasClass(cell: Cell, cls: string): boolean {
    return cell.cls.split(' ').includes(cls);
}

/** The drawing with every `tint` cell in `hue`; `spread` gives each of them its own hue, up to that many degrees
 * either side, drawn with `random`. */
export function tinted(sprite: Sprite, hue: number, random: () => number, spread = 0): Sprite {
    return sprite.map((line) =>
        line.map((cell) => {
            if (!hasClass(cell, 'tint')) return cell;
            const own = hue + (random() * 2 - 1) * spread;
            return { ...cell, hue: (Math.round(own) + 360) % 360 };
        })
    );
}

/** Whether a row holds a character. */
function used(line: Cell[]): boolean {
    return line.some((cell) => cell.ch !== ' ');
}

/** A character for a surface line at this height within its row, from 0 (its foot) to 1 (its top): `_.-'`. */
export function edge(share: number): string {
    return share < 0.25 ? '_' : share < 0.5 ? '.' : share < 0.75 ? '-' : "'";
}

/** The rows that hold a character: the drawing without blank rows at its top or bottom. */
export function trimmed(sprite: Sprite): Sprite {
    const first = sprite.findIndex(used);
    return first < 0 ? [] : sprite.slice(first, sprite.findLastIndex(used) + 1);
}

/** The drawing without blank columns at its sides. */
export function narrowed(sprite: Sprite): Sprite {
    const cols = sprite[0]?.length ?? 0;
    const filled = (col: number) => sprite.some((line) => line[col]!.ch !== ' ');
    let first = 0;
    let last = cols - 1;
    while (first < last && !filled(first)) first++;
    while (last > first && !filled(last)) last--;
    return sprite.map((line) => line.slice(first, last + 1));
}
