// The seabed's small creatures and things in pixel art (docs/adr/0029-small-creatures-are-pixel-art.md): what a
// figure of square pixels is, its poses, coloured in hues drawn for it
// (docs/adr/0030-the-decor-is-generated-from-rules.md) and, if it faces a way, either way; the figures themselves are
// drawn from rules in src/tank/seabed/figures.ts. Rows of palette letters, top first, '.' clear
// (src/tank/pixel-art/rows.ts); src/tank/pixel-art/svg.ts draws them as SVG. Pure: no page.
import { drawUpTo } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { colour } from '../pixel-art/dyes.ts';
import type { Dyed } from '../pixel-art/dyes.ts';
import { PIXEL } from '../pixel-art/rows.ts';
import type { Palette, Pixels, Rows } from '../pixel-art/rows.ts';
import { GRID } from './grid.ts';

/** A figure: its poses, the same size, the first the one it stands in; its colours; the way it faces as drawn, `front`
 * for one that looks the same from either side; and, for a thing that lies still, how many of its bottom rows of pixels
 * the sand may cover. */
export interface Figure extends Dyed {
    poses: readonly [Rows, ...Rows[]];
    faces: 'left' | 'right' | 'front';
    sinks?: number;
}

/** A figure as one floor draws it: a palette, whether it is turned to face the other way, and how many of its bottom
 * rows of pixels are under the sand. */
export interface Look {
    figure: Figure;
    palette: Palette;
    turned: boolean;
    sunk: number;
}

/** How far a creature that roams, a snail or a shrimp, goes the way it faces and back, in columns: the sand is
 * levelled under it that far. */
export const ROAM = 2;

/** A look for this figure: its colours, either way if it faces one, and sunk in the sand by up to as much as it may
 * be. */
export function dress(figure: Figure, random: Random): Look {
    return {
        figure,
        palette: colour(figure, random),
        turned: figure.faces !== 'front' && random() < 0.5,
        sunk: figure.sinks ? drawUpTo(random, figure.sinks) : 0
    };
}

/** Whether a look faces left: a creature that moves goes the way it faces. */
export function facesLeft({ figure, turned }: Look): boolean {
    return (figure.faces === 'left') !== turned;
}

/** A pose of a look, turned if it is, without its rows under the sand: it stands on the sand line as cut. */
export function pose({ figure, palette, turned, sunk }: Look, index = 0): Pixels {
    const rows = (figure.poses[index] ?? figure.poses[0]).slice(0, figure.poses[0].length - sunk);
    return { rows: turned ? rows.map((row) => Array.from(row).toReversed().join('')) : rows, palette };
}

/** How many grid columns and rows a figure takes, rounded up, over columns `column` pixels wide. */
export function cellsOf({ poses: [rows] }: Figure, column: number): { cols: number; rows: number } {
    return {
        cols: Math.ceil((rows[0]!.length * PIXEL) / column),
        rows: Math.ceil((rows.length * PIXEL) / GRID.line)
    };
}
