// A pane of glass that hangs under the words (.intro), which sit in the tank: the list of fish (list.ts) and the
// maker (maker.ts), one open at a time. The tank hides what overflows it, so a pane keeps within the room left there
// (--room, less --room-gap, in src/styles/tank.css). Also, for the maker and the tank (tank.ts): whether a late answer
// may move the focus, and a key that belongs to a composition in the maker's name.
import type { Box } from './card.ts';

/** Fits an open pane in the room under the words, down to the tank's floor, and gives the box of the words, with
 * their buttons, and the pane under them: a fish's card keeps clear of it. Undefined while the pane is hidden. */
export function fitPane(pane: HTMLElement): Box | undefined {
    const words = pane.offsetParent;
    const tank = words instanceof HTMLElement ? words.offsetParent : null;
    if (pane.hidden || !(words instanceof HTMLElement) || !(tank instanceof HTMLElement)) return undefined;
    const room = tank.clientHeight - words.offsetTop - pane.offsetTop;
    pane.style.setProperty('--room', `${room}px`);
    return {
        left: words.offsetLeft,
        top: words.offsetTop,
        width: Math.max(words.offsetWidth, pane.offsetLeft + pane.offsetWidth),
        height: pane.offsetTop + pane.offsetHeight
    };
}

/** Whether the focus is still where this pane left it: on the page, on the pane's button or inside the pane. An answer
 * that comes late may move it then, never from where the visitor put it meanwhile. */
export function focusFree(pane: HTMLElement, button: HTMLElement): boolean {
    const focus = document.activeElement;
    return !focus || focus === document.body || focus === button || pane.contains(focus);
}

/** Whether this key ends a composition (an accent, a kana): it is the field's. Safari ends the composition before the
 * key comes, which it then marks 229. */
export const composing = (event: KeyboardEvent): boolean => event.isComposing || event.keyCode === 229;
