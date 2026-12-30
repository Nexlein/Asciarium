// Pixel art in the page (docs/adr/0029-small-creatures-are-pixel-art.md,
// docs/adr/0032-ascii-and-pixel-art-mixed.md): rows of letters as an SVG of square pixels, a path per letter, built
// through the DOM (docs/architecture.md#rules). A figure's letters name its palette's colours; a motif's name tones
// of the colour around it (TONES in rows.ts), drawn by the classes in src/styles/tank/creatures.css. The bones of the
// owner's fish are shapes of their own (drawing, glyph-element.ts).
import { PIXEL, TONES, pathsOf } from './rows.ts';
import type { Pixels, Rows } from './rows.ts';

const SVG = 'http://www.w3.org/2000/svg';

/** A length as an attribute, to a hundredth. */
const length = (value: number) => String(Number(value.toFixed(2)));

/** An SVG of these classes, `wide` by `high` of its own units, each a pixel of a drawing unless told how many CSS
 * pixels, a path per shape, each path set up by `paint`. */
export function drawing<Shape extends { d: string }>(
    { wide, high, shapes, unit = PIXEL }: { wide: number; high: number; shapes: readonly Shape[]; unit?: number },
    cls: string,
    paint: (path: SVGPathElement, shape: Shape) => void
): SVGSVGElement {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', cls);
    svg.setAttribute('width', length(wide * unit));
    svg.setAttribute('height', length(high * unit));
    svg.setAttribute('viewBox', `0 0 ${length(wide)} ${length(high)}`);
    svg.setAttribute('aria-hidden', 'true');
    for (const shape of shapes) {
        const path = document.createElementNS(SVG, 'path');
        path.setAttribute('d', shape.d);
        paint(path, shape);
        svg.append(path);
    }
    return svg;
}

/** The same for rows of letters, a path per letter. */
function rowsDrawing(rows: Rows, cls: string, paint: (path: SVGPathElement, letter: string) => void): SVGSVGElement {
    const shapes = Array.from(pathsOf(rows), ([letter, d]) => ({ letter, d }));
    return drawing({ wide: rows[0]!.length, high: rows.length, shapes }, cls, (path, { letter }) =>
        paint(path, letter)
    );
}

/** A drawing in its palette, of these classes, a figure of the seabed's unless told otherwise: a letter not in the
 * palette takes the colour around it. */
export function pixelArt({ rows, palette }: Pixels, cls = 'seabed-pixels'): SVGSVGElement {
    return rowsDrawing(rows, cls, (path, letter) => path.setAttribute('fill', palette[letter] ?? 'currentColor'));
}

/** A motif in the colour around it, its tones lighter or darker by their classes. */
export function motifArt(rows: Rows): SVGSVGElement {
    return rowsDrawing(rows, 'motif', (path, letter) => {
        path.setAttribute('fill', 'currentColor');
        const tone = TONES[letter];
        if (tone && tone !== 'colour') path.setAttribute('class', `motif-${tone}`);
    });
}
