// A fish's hues in the page (ADR 0025): the chroma each hue takes (chroma.ts) in the theme as it is, in a style sheet of
// its own, filled again when the theme changes. An element takes a hue through data-hue (tint).
import { THEME_EVENT } from '../../ui/themes.ts';
import { hueSheet } from './chroma.ts';

/** Gives an element a fish's hue: its --hue and --chroma, from the sheet. */
export function tint(element: HTMLElement, hue: number): void {
    element.dataset.hue = String(hue);
}

/** Adds the sheet to the page, for the theme as it is, and fills it again when the theme changes. */
export function showHues(): void {
    const sheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    const fill = () => {
        const tokens = getComputedStyle(document.documentElement);
        sheet.replaceSync(
            hueSheet(Number(tokens.getPropertyValue('--fish-l')), Number(tokens.getPropertyValue('--fish-vivid')))
        );
    };
    fill();
    window.addEventListener(THEME_EVENT, fill);
}
