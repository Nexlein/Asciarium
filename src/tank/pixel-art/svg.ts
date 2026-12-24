// Pixel art in the page (docs/adr/0029-small-creatures-are-pixel-art.md,
// docs/adr/0032-ascii-and-pixel-art-mixed.md): rows of letters as an SVG of square pixels, a path per letter, built
// through the DOM (docs/architecture.md#rules). A figure's letters name its palette's colours; a motif's name tones
// of the colour around it (TONES in rows.ts), drawn by the classes in src/styles/tank/creatures.css. The bones of the
// owner's fish set up their own paths (drawing, glyph-element.ts).
import { PIXEL, TONES, pathsOf } from './rows.ts';
import type { Pixels, Rows } from './rows.ts';

const SVG = 'http://www.w3.org/2000/svg';

/** An SVG of these classes for `rows`, a path per letter, each path set up by `paint`. */
export function drawing(rows: Rows, cls: string, paint: (path: SVGPathElement, letter: string) => void): SVGSVGElement {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', cls);
    svg.setAttribute('width', String(rows[0]!.length * PIXEL));
    svg.setAttribute('height', String(rows.length * PIXEL));
    svg.setAttribute('viewBox', `0 0 ${rows[0]!.length} ${rows.length}`);
    svg.setAttribute('aria-hidden', 'true');
    for (const [letter, d] of pathsOf(rows)) {
        const path = document.createElementNS(SVG, 'path');
        path.setAttribute('d', d);
        paint(path, letter);
        svg.append(path);
    }
    return svg;
}

/** A drawing in its palette, of these classes, a figure of the seabed's unless told otherwise: a letter not in the
 * palette takes the colour around it. */
export function pixelArt({ rows, palette }: Pixels, cls = 'seabed-pixels'): SVGSVGElement {
    return drawing(rows, cls, (path, letter) => path.setAttribute('fill', palette[letter] ?? 'currentColor'));
}

/** A motif in the colour around it, its tones lighter or darker by their classes. */
export function motifArt(rows: Rows): SVGSVGElement {
    return drawing(rows, 'motif', (path, letter) => {
        path.setAttribute('fill', 'currentColor');
        const tone = TONES[letter];
        if (tone && tone !== 'colour') path.setAttribute('class', `motif-${tone}`);
    });
}
