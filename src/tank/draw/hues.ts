// A fish's hues in the page (ADR 0025): the chroma each hue takes (chroma.ts) in the theme as it is, in a style sheet
// of its own, filled again when the theme changes. An element takes a hue through data-hue (tint).
import type { FishSegment } from '../../../shared/fish.ts';
import { THEME_EVENT } from '../../ui/themes.ts';
import { hueSheet } from './chroma.ts';

/** Gives an element a fish's hue: its --hue and --chroma, from the sheet. */
export function tint(element: HTMLElement | SVGElement, hue: number): void {
    element.dataset.hue = String(hue);
}

/** Gives an element the colour of a fish's part (.fish-part), in place of the one it had. */
export function inColour(element: HTMLElement | SVGElement, colour: FishSegment['colour']): void {
    element.classList.add('fish-part');
    element.classList.toggle('fish-ink', colour === 'ink');
    if (colour === 'ink') delete element.dataset.hue;
    else tint(element, colour);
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
