// What takes the visit's light, in the page: a low poly thing (docs/adr/0075-low-poly.md), an SVG, a path per tone,
// its colour in each theme for the styles to take one (.facet in src/styles/tank/low-poly.css); a drawing in lit
// pixels, the same (docs/adr/0085-the-whole-seabed-in-three-styles.md, .relief in src/styles/seabed.css); or a motif,
// in the colour around it. Built through the DOM (docs/architecture.md#rules).
import { lit, runsOf } from '../pixel-art/relief.ts';
import type { Relief } from '../pixel-art/relief.ts';
import { drawing } from '../pixel-art/svg.ts';
import { coloursOf, facetsOf, layersOf } from './facets.ts';
import type { Colours } from './facets.ts';
import { visitLight } from './light.ts';
import type { Light } from './light.ts';
import type { Motif } from './motifs.ts';
import type { Solid } from './solids.ts';
import type { Paint } from './tones.ts';

/** Gives a shape its colour in each theme, for the styles to take one, and its share of the text's. */
export function colourIn(style: CSSStyleDeclaration, { night, day, ink }: Colours): void {
    style.setProperty('--night', night);
    style.setProperty('--day', day);
    style.setProperty('--text-share', `${ink}%`);
}

/** This thing in the visit's light, unless told another, as an SVG of these classes, a pixel for each of its units. */
export function facetArt<Colour extends string>(
    { wide, high, faces }: Solid<Colour>,
    paints: Readonly<Record<Colour, Paint>>,
    cls: string,
    light: Light = visitLight()
): SVGSVGElement {
    const shapes = facetsOf(faces, paints, light);
    return drawing({ wide, high, shapes, unit: 1 }, cls, (path, facet) => {
        path.classList.add('facet');
        path.classList.toggle('bone-jaw', facet.jaw);
        colourIn(path.style, facet);
    });
}

/** This drawing in pixels in the visit's light, as an SVG, its pixels square and kept sharp. */
export function reliefArt<Colour extends string>(
    relief: Relief<Colour>,
    paints: Readonly<Record<Colour, Paint>>
): SVGSVGElement {
    const light = visitLight();
    const shapes = runsOf(lit(relief, paints, light));
    return drawing({ ...relief, shapes }, 'relief', ({ style }, { tint, step }) =>
        colourIn(style, coloursOf(paints[tint], light.warm, step))
    );
}

/** The tones of a motif, darkest first, whatever the colour around it: how much of it each keeps, in percent, and what
 * takes the rest, the blue of deep water in shade, the sun's light over it. */
const SHADES = [
    { own: 58, toward: '#0b1440' },
    { own: 72, toward: '#0b1440' },
    { own: 86, toward: '#0b1440' },
    { own: 100, toward: '#fff' },
    { own: 84, toward: '#fff6dc' },
    { own: 70, toward: '#fff6dc' }
] as const;
/** Its colours that no light changes. */
const HELD = { own: {}, light: { flat: 3 }, dark: { flat: 3 }, glow: { flat: 3 } } as const;

/** A motif's shapes in the visit's light: each a shade of the colour around it, or one of its tones, which no light
 * changes. */
export const motifShapes = ({ faces }: Motif) =>
    layersOf(faces, HELD, visitLight()).map(({ d, colour, step }) =>
        colour === 'own' ? { d, shade: SHADES[step] } : { d, tone: colour }
    );

/** A motif in the visit's light, in the colour around it (.motif in src/styles/tank/creatures.css). */
export function motifFacets(motif: Motif): SVGSVGElement {
    const { wide, high } = motif;
    const shapes = motifShapes(motif);
    return drawing({ wide, high, shapes, unit: 1 }, 'motif motif-facets', (path, { shade, tone }) => {
        path.setAttribute('class', shade ? 'facet' : `motif-${tone}`);
        if (!shade) return;
        path.style.setProperty('--own', `${shade.own}%`);
        path.style.setProperty('--toward', shade.toward);
    });
}
