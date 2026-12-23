// The seabed's small creatures and things in pixel art (docs/adr/0029-small-creatures-are-pixel-art.md): what a
// figure of square pixels is, its poses, coloured in hues drawn for it
// (docs/adr/0030-the-decor-is-generated-from-rules.md) and, if it faces a way, either way; the figures themselves are
// drawn from rules in src/tank/seabed/figures.ts. Rows of palette letters, top first, '.' clear
// (src/tank/pixel-art/rows.ts); src/tank/pixel-art/svg.ts draws them as SVG. Pure: no page.
import { between, drawUpTo, drawWeighted, within } from '../world/chance.ts';
import type { Random, Range } from '../world/chance.ts';
import { PIXEL } from '../pixel-art/rows.ts';
import type { Palette, Pixels, Rows } from '../pixel-art/rows.ts';
import { GRID } from './grid.ts';
/** A letter's tone: its lightness and chroma (oklch), and how many degrees it turns off its dye's hue. */
interface Tone {
    l: number;
    c: number;
    turn?: number;
}

/** Letters that share one hue, drawn within `hues` (in degrees; past 360 wraps round), each at its tone: a shell and
 * its outline, the glass of a bottle. */
export interface Dye {
    hues: readonly [Range, ...Range[]];
    tones: Readonly<Record<string, Tone>>;
}

/** A figure: its poses, the same size, the first the one it stands in; its dyes, each drawn its own hue, and the
 * colours that never change (an eye, a pearl, paper); the way it faces as drawn, `front` for one that looks the same
 * from either side; and, for a thing that lies still, how many of its bottom rows of pixels the sand may cover. */
export interface Figure {
    poses: readonly [Rows, ...Rows[]];
    dyes: readonly [Dye, ...Dye[]];
    fixed?: Palette;
    faces: 'left' | 'right' | 'front';
    sinks?: number;
}

/** How far a figure's colours stray from its tones as drawn: lighter or darker by up to `light`, more or less vivid by
 * the `vivid` factor. Within these the figures keep their contrast, in both themes. */
export const STRAY = { light: 0.04, vivid: [0.75, 1.2] } as const;

/** A palette for a figure's dyes, or a crown's (src/tank/draw/crown.ts): each in a hue drawn within its ranges, each
 * degree of them as likely, so a narrow range is not drawn as often as a wide one; the whole a little lighter or
 * darker, more or less vivid. */
export function colour({ dyes, fixed }: Pick<Figure, 'dyes' | 'fixed'>, random: Random): Palette {
    const light = between(random, -STRAY.light, STRAY.light);
    const vivid = within(random, STRAY.vivid);
    const palette: Record<string, string> = { ...fixed };
    for (const { hues, tones } of dyes) {
        const { from, to } = drawWeighted(
            random,
            hues.map(([low, high]) => ({ from: low, to: high, weight: high - low }))
        );
        const hue = between(random, from, to);
        for (const [letter, { l, c, turn = 0 }] of Object.entries(tones))
            palette[letter] =
                `oklch(${(l + light).toFixed(3)} ${(c * vivid).toFixed(3)} ${((hue + turn + 360) % 360).toFixed(1)})`;
    }
    return palette;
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
