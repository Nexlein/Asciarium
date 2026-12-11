// The seabed's drawings: characters on a grid, each with the classes that colour it (src/styles/seabed.css) and, for a
// living thing, a hue of its own (docs/adr/0028-the-seabed-is-drawn-at-random.md). Pure: no page, no randomness.

/** The grid's type: 12 px characters on 12 px rows, so box lines join, its foot this far over its plane's. A column
 * is the mono font's advance wide, 7.2 px by its metrics, which some systems round down to 7 px: the page measures it
 * (src/tank/seabed/seabed.ts), and the composer, which has no page, sizes the pixel creatures against the narrowest,
 * so none runs past the columns it takes (src/tank/seabed/pixels.ts). */
export const GRID = { font: 12, line: 12, base: 20, narrowest: 7 } as const;

/** One character of a drawing. `cls` names its classes, without their `sb-` prefix, space-separated; `hue`, when set,
 * colours it at the fish's lightness and chroma; a cell marked `tint` takes its piece's hue (tinted() below). */
export interface Cell {
    ch: string;
    cls: string;
    hue?: number;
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

/** A drawing from runs of text, each with its classes: a row is a list of runs, and rows are padded to the longest.
 * For a piece whose parts take different classes on one row. */
export function runs(rows: readonly (readonly (readonly [text: string, cls: string])[])[]): Sprite {
    const lines = rows.map((parts) => parts.flatMap(([text, cls]) => row(text, () => cls)));
    const cols = Math.max(...lines.map((line) => line.length));
    return lines.map((line) => line.concat(Array.from({ length: cols - line.length }, space)));
}

/** How many columns a drawing takes. */
export function widthOf(sprite: Sprite): number {
    return Math.max(0, ...sprite.map((line) => line.length));
}

/** The drawing as plain text, one line per row: for the tests, and for reading a drawing in a terminal. */
export function textOf(sprite: Sprite): string {
    return sprite.map((line) => line.map((cell) => cell.ch).join('')).join('\n');
}

/** The drawing with every `tint` cell in `hue`; `spread` gives each of them its own hue, up to that many degrees
 * either side, drawn with `random`. */
export function tinted(sprite: Sprite, hue: number, random: () => number, spread = 0): Sprite {
    return sprite.map((line) =>
        line.map((cell) => {
            if (!cell.cls.split(' ').includes('tint')) return cell;
            const own = hue + (random() * 2 - 1) * spread;
            return { ch: cell.ch, cls: cell.cls, hue: (Math.round(own) + 360) % 360 };
        })
    );
}

/** Whether a row holds a character. */
function used(line: Cell[]): boolean {
    return line.some((cell) => cell.ch !== ' ');
}

/** The rows that hold a character: the drawing without blank rows at its top or bottom. */
export function trimmed(sprite: Sprite): Sprite {
    const first = sprite.findIndex(used);
    return first < 0 ? [] : sprite.slice(first, sprite.findLastIndex(used) + 1);
}
