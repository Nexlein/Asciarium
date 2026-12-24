// A low poly thing in the page (docs/adr/0075-low-poly.md): an SVG, a path per tone, its colour in each theme for the
// styles to take one (.facet in src/styles/tank/low-poly.css); or a motif, in the colour around it. Built through the
// DOM (docs/architecture.md#rules).
import { drawing } from '../pixel-art/svg.ts';
import { facetsOf, layersOf } from './facets.ts';
import { visitLight } from './light.ts';
import type { Light } from './light.ts';
import type { Motif } from './motifs.ts';
import type { Solid } from './solids.ts';
import type { Paint } from './tones.ts';

/** This thing in the visit's light, unless told another, as an SVG of these classes, a pixel for each of its units. */
export function facetArt<Colour extends string>(
    { wide, high, faces }: Solid<Colour>,
    paints: Readonly<Record<Colour, Paint>>,
    cls: string,
    light: Light = visitLight()
): SVGSVGElement {
    const shapes = facetsOf(faces, paints, light);
    return drawing({ wide, high, shapes, unit: 1 }, cls, (path, { night, day, ink, jaw }) => {
        path.classList.add('facet');
        path.classList.toggle('bone-jaw', jaw);
        path.style.setProperty('--night', night);
        path.style.setProperty('--day', day);
        path.style.setProperty('--text-share', `${ink}%`);
    });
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

/** A motif in the visit's light, in the colour around it (.motif in src/styles/tank/creatures.css). */
export function motifFacets({ wide, high, faces }: Motif): SVGSVGElement {
    const shapes = layersOf(faces, HELD, visitLight());
    return drawing({ wide, high, shapes, unit: 1 }, 'motif motif-facets', (path, { colour, step }) => {
        path.setAttribute('class', colour === 'own' ? 'facet' : `motif-${colour}`);
        if (colour !== 'own') return;
        path.style.setProperty('--own', `${SHADES[step].own}%`);
        path.style.setProperty('--toward', SHADES[step].toward);
    });
}
