// One star of the arrival's sky (src/tank/world/stars.ts), in the page: in characters, in pixels or in low poly, of its
// own size, colour and light, twinkling if it does (docs/adr/0083-a-night-sky-never-twice-the-same.md).
import * as facets from '../low-poly/motifs.ts';
import { motifFacets } from '../low-poly/svg.ts';
import * as pixels from '../pixel-art/motifs.ts';
import { PIXEL } from '../pixel-art/rows.ts';
import { motifArt } from '../pixel-art/svg.ts';
import type { Random } from '../world/chance.ts';
import { GLYPHS, glyph } from '../world/glyphs.ts';
import type { MotifStyle } from '../world/mix.ts';
import type { Star } from '../world/stars.ts';

/** In characters: under this width, in pixels, a star is a point, a character several times as large as what shows of
 * it; over it, a character about twice as large. */
const POINT = { under: 3.6, times: 4.4 } as const;
const HEAD_TIMES = 2.3;
/** How light a star's colour is, in oklch: nearly white, whatever its hue. */
const LIGHT = 0.95;

/** A star this wide, in each style. */
const DRAWINGS: Record<MotifStyle, (random: Random, size: number) => SVGSVGElement | string> = {
    ascii: (random, size) => glyph(random, size < POINT.under ? GLYPHS.starpoint : GLYPHS.starhead),
    pixel: (random, size) => motifArt(pixels.star(random, Math.round((size / PIXEL - 1) / 2))),
    facets: (random, size) => motifFacets(facets.star(random, size / 2))
};

/** Puts a star in `parent`, its middle at `left` and `top`, lengths in CSS; its twinkle, if it does, to cancel. */
export function putStar(parent: HTMLElement, star: Star, left: string, top: string, random: Random): Animation[] {
    const { style, size, clear, hue, chroma, twinkle } = star;
    const element = document.createElement('span');
    element.className = 'sky-star';
    element.append(DRAWINGS[style](random, size));
    Object.assign(element.style, {
        left,
        top,
        opacity: clear.toFixed(2),
        color: `oklch(${LIGHT} ${chroma.toFixed(3)} ${hue.toFixed(0)})`,
        fontSize: `${(size * (size < POINT.under ? POINT.times : HEAD_TIMES)).toFixed(1)}px`
    });
    parent.append(element);
    if (!twinkle) return [];
    const { dim, took, wait } = twinkle;
    const timing = { duration: took * 1000, delay: wait * 1000, direction: 'alternate', iterations: Infinity } as const;
    return [element.animate([{ opacity: clear }, { opacity: dim }], timing)];
}
