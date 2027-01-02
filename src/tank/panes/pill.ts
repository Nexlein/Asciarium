// A button built in the page, as every button reads (docs/design/buttons-and-brand.md, "Buttons"): its words between brackets, an icon
// in pixels before them now and then.
import type { Rows } from '../pixel-art/rows.ts';
import { motifArt } from '../pixel-art/svg.ts';

/** A button's bracket, seen and not read (.pill in src/styles/tank/words.css). */
export function bracket(): HTMLElement {
    const span = document.createElement('span');
    span.className = 'bracket';
    span.setAttribute('aria-hidden', 'true');
    return span;
}

/** A pixel icon in this holder, in place of the one before. */
export function showIcon(holder: Element, rows: Rows): void {
    holder.replaceChildren(motifArt(rows));
}

/** An icon in pixels in a button's brackets, in the colour of its words. */
export function pillIcon(rows: Rows): HTMLElement {
    const span = document.createElement('span');
    span.className = 'pill-icon';
    showIcon(span, rows);
    return span;
}
