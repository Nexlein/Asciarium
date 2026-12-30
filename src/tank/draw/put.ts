// Puts a piece of the page's arrival in its layer, the sky, the sea or the rush of bubbles
// (docs/adr/0036-the-page-arrives-from-above-the-water.md). Styles through the CSSOM, text as text
// (docs/adr/0005-strict-csp-no-third-party.md).

/** What stands for a thing in the page: its characters, or its drawing. */
export type Drawing = SVGSVGElement | string;

/** How wide a character is, a share of its size (--font-mono, src/styles/tokens.css). */
export const COLUMN = 0.6;

/** A share, as a CSS percentage. */
export const percent = (share: number) => `${(share * 100).toFixed(2)}%`;

/** An element of `kind` (a class) holding what is given, `across` its parent (a share, 0 to 1) and `top` percent
 * down, in `parent`. */
export function put(
    parent: HTMLElement,
    kind: string,
    across: number,
    top: number,
    ...holding: Drawing[]
): HTMLElement {
    const element = document.createElement('div');
    element.className = kind;
    element.append(...holding);
    element.style.left = percent(across);
    element.style.top = `${top.toFixed(2)}%`;
    parent.append(element);
    return element;
}
