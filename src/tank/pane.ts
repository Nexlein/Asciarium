// A pane of glass that hangs under the words (.intro), which sit in the tank: the list of fish (list.ts) and the
// maker (maker.ts), one open at a time. The tank hides what overflows it, so a pane keeps within the room left there
// (--room in src/styles/tank.css).
import type { Box } from './card.ts';

/** How far above the tank's floor a pane stops, in pixels. */
const ROOM_GAP = 12;

/** Fits an open pane in the room under the words, and gives the box of the words, with their buttons, and the pane
 * under them: a fish's card keeps clear of it. Undefined while the pane is hidden. */
export function fitPane(pane: HTMLElement): Box | undefined {
    const words = pane.offsetParent;
    const tank = words instanceof HTMLElement ? words.offsetParent : null;
    if (pane.hidden || !(words instanceof HTMLElement) || !(tank instanceof HTMLElement)) return undefined;
    const room = tank.clientHeight - words.offsetTop - pane.offsetTop - ROOM_GAP;
    pane.style.setProperty('--room', `${room}px`);
    return {
        left: words.offsetLeft,
        top: words.offsetTop,
        width: Math.max(words.offsetWidth, pane.offsetLeft + pane.offsetWidth),
        height: pane.offsetTop + pane.offsetHeight
    };
}
