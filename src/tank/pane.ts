// A pane of glass that hangs under the words (.intro), which sit in the tank: the list of fish (list.ts) and the
// maker (maker.ts), one open at a time. The tank hides what overflows it, so a pane keeps within the room left there
// (--room, less --room-gap, in src/styles/tank.css). Also, for the maker and the tank (tank.ts): whether a late answer
// may move the focus; and, for any pane's Escape and the tank's, a key that belongs to a composition.
import type { Box } from './card.ts';

/** Fits an open pane in the room under the words, down to the tank's floor, and gives the box of the words, with
 * their buttons, and the pane under them: a fish's card keeps clear of it. Undefined while the pane is hidden. */
function fitPane(pane: HTMLElement): Box | undefined {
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

/** What a pane asks of the code that fills it. */
export interface PaneHandlers {
    /** It is about to show: what it shows is built now, so it is measured whole. */
    opening(): void;
    /** It shows, measured: the focus goes in. */
    opened(): void;
    /** It closed. */
    closed?(): void;
}

export interface Pane {
    /** Whether it is open. */
    isOpen(): boolean;
    /** While it is open, the box in the tank of the words, with the button, and the pane under them, as last
     * measured: a fish's card keeps clear of it. */
    area(): Box | undefined;
    /** Measures that box again: when the tank is laid out, or the pane changed height (it does so itself while
     * open). */
    measure(): void;
    /** Closes it, the focus left where it is. Nothing when it is closed. */
    close(): void;
    /** Closed from inside: the focus goes back to the button that opened it. */
    leave(): void;
}

/** The pane open now, if any: opening another closes it. */
let shown: Pane | undefined;

/** The pane open under the words, if any. */
export const shownPane = (): Pane | undefined => shown;

/** A pane under the words that `button` opens and closes. Escape closes it, wherever the focus is: from inside, the
 * focus goes back to its button; anywhere else, it stays where it is. Taken first by what handles Escape on the way
 * down (a card the mouse brought, in tank.ts) or inside the pane (the report's question, report.ts); a key that ends a
 * composition is the field's. */
export function createPane(button: HTMLElement, pane: HTMLElement, to: PaneHandlers): Pane {
    let area: Box | undefined;
    // While it is open, it grows with what it says (a maker's error, a report's answer): measured again each time
    const grows = new ResizeObserver(() => self.measure());
    const self: Pane = {
        isOpen: () => !pane.hidden,
        area: () => area,
        measure() {
            area = fitPane(pane);
        },
        close() {
            if (pane.hidden) return;
            pane.hidden = true;
            button.setAttribute('aria-expanded', 'false');
            grows.disconnect();
            area = undefined;
            if (shown === self) shown = undefined;
            to.closed?.();
        },
        leave() {
            self.close();
            button.focus();
        }
    };
    const open = () => {
        shown?.close();
        to.opening();
        pane.hidden = false;
        button.setAttribute('aria-expanded', 'true');
        shown = self;
        self.measure();
        grows.observe(pane);
        to.opened();
    };

    button.addEventListener('click', () => (pane.hidden ? open() : self.close()));
    window.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented || pane.hidden || composing(event)) return;
        event.preventDefault();
        if (pane.contains(document.activeElement)) self.leave();
        else self.close();
    });
    return self;
}
