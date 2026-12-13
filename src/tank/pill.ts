// A button built in the page, as every button reads (docs/design.md, "Buttons"): its words between brackets, an icon
// in pixels before them now and then.
import type { Rows } from './pixel-art/rows.ts';
import { motifArt } from './pixel-art/svg.ts';

/** A button's bracket, seen and not read (.pill in src/styles/tank.css). */
export function bracket(): HTMLElement {
    const span = document.createElement('span');
    span.className = 'bracket';
    span.setAttribute('aria-hidden', 'true');
    return span;
}

/** An icon in pixels in a button's brackets, in the colour of its words. */
export function pillIcon(rows: Rows): HTMLElement {
    const span = document.createElement('span');
    span.className = 'pill-icon';
    span.append(motifArt(rows));
    return span;
}
