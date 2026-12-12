// Pixel drawings in the page (docs/adr/0029-small-creatures-are-pixel-art.md,
// docs/adr/0032-ascii-and-pixel-art-mixed.md): rows of letters as an SVG of square pixels, a path per letter, built
// through the DOM (docs/architecture.md#rules). A figure's letters name its palette's colours; a motif's name tones of
// the colour around it (src/tank/motifs.ts), drawn by the classes in src/styles/tank.css.
import { TONES } from './motifs.ts';
import { PIXEL } from './pixel-rows.ts';
import type { Rows } from './pixel-rows.ts';
import type { Pixels } from './seabed/pixels.ts';

const SVG = 'http://www.w3.org/2000/svg';

/** An SVG of these classes for `rows`, a path per letter, each path set up by `paint`. */
function drawing(rows: Rows, cls: string, paint: (path: SVGPathElement, letter: string) => void): SVGSVGElement {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', cls);
    svg.setAttribute('width', String(rows[0]!.length * PIXEL));
    svg.setAttribute('height', String(rows.length * PIXEL));
    svg.setAttribute('viewBox', `0 0 ${rows[0]!.length} ${rows.length}`);
    svg.setAttribute('aria-hidden', 'true');
    const runs = new Map<string, string>();
    rows.forEach((row, y) =>
        Array.from(row).forEach((ch, x) => {
            if (ch !== '.') runs.set(ch, `${runs.get(ch) ?? ''}M${x} ${y}h1v1h-1z`);
        })
    );
    for (const [letter, d] of runs) {
        const path = document.createElementNS(SVG, 'path');
        path.setAttribute('d', d);
        paint(path, letter);
        svg.append(path);
    }
    return svg;
}

/** A figure's pose in its palette: a letter not in it takes the colour around it. */
export function pixelArt({ rows, palette }: Pixels): SVGSVGElement {
    return drawing(rows, 'seabed-pixels', (path, letter) =>
        path.setAttribute('fill', palette[letter] ?? 'currentColor')
    );
}

/** A motif in the colour around it, its tones lighter or darker by their classes. */
export function motifArt(rows: Rows): SVGSVGElement {
    return drawing(rows, 'motif', (path, letter) => {
        path.setAttribute('fill', 'currentColor');
        const tone = TONES[letter as keyof typeof TONES];
        if (tone !== 'colour') path.setAttribute('class', `motif-${tone}`);
    });
}
