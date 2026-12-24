// A low poly thing in the page (docs/adr/0075-low-poly.md): an SVG, a path per tone, its colour in each theme for the
// styles to take one (.facet in src/styles/tank/low-poly.css). Built through the DOM
// (docs/architecture.md#rules).
import { drawing } from '../pixel-art/svg.ts';
import { facetsOf } from './facets.ts';
import { visitLight } from './light.ts';
import type { Light } from './light.ts';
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
