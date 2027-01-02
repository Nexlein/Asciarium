// The seabed's small creatures and things in pixel art (docs/adr/0029-small-creatures-are-pixel-art.md): what a figure
// of square pixels is, its poses, in rows of palette letters, top first, '.' clear (src/tank/pixel-art/rows.ts), and
// how one is cut to stand on a floor. The figures themselves are drawn on the spot in src/tank/seabed/figures/, from
// rules and ranges (docs/adr/0045-pixel-creatures-from-rules.md), their parts as well as their sizes, so a floor seldom
// draws a crab or a shell another drew (docs/adr/0060-figures-drawn-from-enough-parts-to-seldom-repeat.md). A figure
// keeps its silhouette and its letters, and its poses come from the same drawn sizes, so one that moves stays itself;
// its colours and the way it faces are drawn with its low poly twin's (looks.ts). Pure: no page.
import type { Dyed } from '../../pixel-art/dyes.ts';
import { PIXEL } from '../../pixel-art/rows.ts';
import type { Rows } from '../../pixel-art/rows.ts';

/** A figure: its poses, the same size, the first the one it stands in; its colours; the way it faces as drawn, `front`
 * for one that looks the same from either side; and, for a thing that lies still, how many of its bottom rows of pixels
 * the sand may cover. */
export interface Figure extends Dyed {
    poses: readonly [Rows, ...Rows[]];
    facing: 'left' | 'right' | 'front';
    sinks?: number;
}

/** A pose of a figure, turned to face the other way or not, without `sunk` of its bottom rows. */
export function rowsOf({ poses }: Figure, index: number, turned: boolean, sunk: number): Rows {
    const rows = (poses[index] ?? poses[0]).slice(0, poses[0].length - sunk);
    return turned ? rows.map((row) => Array.from(row).toReversed().join('')) : rows;
}

/** How wide and how high a figure is, in CSS pixels. */
export function figureSize({ poses: [rows] }: Figure): { wide: number; high: number } {
    return { wide: rows[0]!.length * PIXEL, high: rows.length * PIXEL };
}
