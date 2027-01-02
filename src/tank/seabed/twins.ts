// The seabed's twins (docs/adr/0032-ascii-and-pixel-art-mixed.md): what may be drawn in characters or in pixels, or in
// characters with some of its parts in pixels. A twin in pixels comes from the same shape its characters would draw,
// in the same hues, and takes the same columns; a mixed one keeps its characters and draws some of them as motifs
// (src/tank/seabed/motifs.ts). An anemone in low poly comes from that shape too. The figures in pixels are in
// figures/garden.ts. Pure: no page.
import type { Random } from '../world/chance.ts';
import { pixelParts } from '../world/mix.ts';
import type { Style } from '../world/mix.ts';
import type { Rows } from '../pixel-art/rows.ts';
import { core, tentacle } from './figures/garden.ts';
import { hasClass } from './grid.ts';
import type { Sprite } from './grid.ts';
import { anemone } from './low-poly/garden.ts';
import type { FacetedAnemone } from './low-poly/garden.ts';
import { tintsOf } from '../low-poly/tints.ts';
import type { Paints } from '../low-poly/tints.ts';
import * as motifs from './motifs.ts';
import { anglesOf } from './pieces.ts';
import type { AnemoneShape } from './pieces.ts';

/** How many cells of a drawing are of this class. */
export function countOf(sprite: Sprite, cls: string): number {
    return sprite.flat().filter((cell) => hasClass(cell, cls)).length;
}

/** The drawing with its cells of this class, in reading order, drawn as `motif` where `parts` says so. */
export function withMotifs(sprite: Sprite, cls: string, motif: Rows, parts: readonly boolean[]): Sprite {
    let at = 0;
    return sprite.map((line) => line.map((cell) => (hasClass(cell, cls) && parts[at++] ? { ...cell, motif } : cell)));
}

/** The drawing mixed: its cells of this class drawn as `motif`, each by a share the drawing draws, one at least. */
export function mixedWith(sprite: Sprite, cls: string, motif: Rows, random: Random): Sprite {
    return withMotifs(sprite, cls, motif, pixelParts(random, countOf(sprite, cls)));
}

/** How an anemone is drawn: in characters; in pixels, each tentacle at its angle over its core; in low poly, its
 * tentacles behind its body; or in characters, the beads of some of its tentacles in pixels. */
export type AnemoneDrawing =
    | { style: 'ascii' }
    | { style: 'pixel'; tentacles: Rows[]; core: Rows }
    | ({ style: 'facets'; paints: Paints } & FacetedAnemone)
    | { style: 'mixed'; beads: boolean[]; bead: Rows };

/** An anemone of this shape and hue, drawn in this style, what is not characters with `random`. */
export function anemoneDrawing(style: Style, shape: AnemoneShape, hue: number, random: Random): AnemoneDrawing {
    if (style === 'pixel')
        return { style, tentacles: anglesOf(shape).map((angle) => tentacle(angle, shape.length)), core: core(random) };
    if (style === 'facets') return { style, ...anemone(random, shape), paints: tintsOf(random, hue) };
    if (style === 'mixed') return { style, beads: pixelParts(random, shape.tentacles), bead: motifs.bead(random) };
    return { style };
}
