// A pane of glass that hangs under the words (.intro), which sit in the tank: the list of fish (list.ts), the maker
// (maker.ts) and the visitor's own links (my-links.ts), one open at a time. The tank hides what overflows it, so a pane
// keeps within the room left there (--room, less --room-gap, in src/styles/tank/panes.css). Also, for the maker and the
// tank (own.ts, tank.ts): whether a late answer may move the focus; whether an Escape is for the page to
// answer; the box of the words with what hangs under them, the hint too (hint.ts); and one send at a time from a button
// (maker.ts, my-links.ts, report.ts, share-button.ts, share/take-away.ts).
import type { Box } from '../world/sim.ts';
import { menuIsOpen } from './menu.ts';

/** The words an open pane hangs under, and the tank they sit in. Undefined while the pane is hidden. */
function placeOf(pane: HTMLElement): { words: HTMLElement; tank: HTMLElement } | undefined {
    const words = pane.offsetParent;
    const tank = words instanceof HTMLElement ? words.offsetParent : null;
    if (pane.hidden || !(words instanceof HTMLElement) || !(tank instanceof HTMLElement)) return undefined;
    return { words, tank };
}

/** Fits an open pane in the room under the words, down to the tank's floor. The room caps the pane's height
 * (max-height), so it is set as the tank or the words change, never as the pane grows: that would grow it again in
 * the same frame (a ResizeObserver loop). */
function fitRoom(pane: HTMLElement): void {
    const place = placeOf(pane);
    if (!place) return;
    const room = place.tank.clientHeight - place.words.offsetTop - pane.offsetTop;
    pane.style.setProperty('--room', `${room}px`);
}

/** The box of the words, with their buttons, and what hangs under them (`under`, in their pixels: an open pane, the
 * hint): a fish's card keeps clear of it, of the hint while it can. */
export function areaUnder(words: HTMLElement, under: HTMLElement): Box {
    return {
        left: words.offsetLeft,
        top: words.offsetTop,
        width: Math.max(words.offsetWidth, under.offsetLeft + under.offsetWidth),
        height: under.offsetTop + under.offsetHeight
    };
}

/** The box of the words and the open pane under them. */
function areaOf(pane: HTMLElement): Box | undefined {
    const words = placeOf(pane)?.words;
    return words && areaUnder(words, pane);
}

/** Whether the focus is still where this pane left it: on the page, on the pane's button or inside the pane. An answer
 * that comes late may move it then, never from where the visitor put it meanwhile. */
export function focusFree(pane: HTMLElement, button: HTMLElement): boolean {
    const focus = document.activeElement;
    return !focus || focus === document.body || focus === button || pane.contains(focus);
}

/** Whether this key ends a composition (an accent, a kana): it is the field's. Safari ends the composition before the
 * key comes, which it then marks 229. */
const composing = (event: KeyboardEvent): boolean => event.isComposing || event.keyCode === 229;

/** Whether this key is an Escape for the page to answer: one that nothing took, no composition's, and no open menu's,
 * which the browser closes on it (menu.ts). */
export const isFreeEscape = (event: KeyboardEvent): boolean =>
    event.key === 'Escape' && !event.defaultPrevented && !composing(event) && !menuIsOpen();

/** The buttons whose send is on its way. */
const busy = new WeakSet<Element>();

/** Whether a send is on its way from this button. */
export const isBusy = (button: Element): boolean => busy.has(button);

/** One send at a time from `button`: `run` starts it, unless one is on its way already, and may decline (undefined).
 * Till it ends, even by throwing, the button keeps the focus but reads as unavailable (aria-disabled). Undefined when
 * nothing was sent. */
export function busyWhile<T>(button: Element, run: () => Promise<T> | undefined): Promise<T> | undefined {
    if (busy.has(button)) return undefined;
    const sent = run();
    if (!sent) return undefined;
    busy.add(button);
    button.setAttribute('aria-disabled', 'true');
    return sent.finally(() => {
        busy.delete(button);
        button.removeAttribute('aria-disabled');
    });
}

/** What a pane asks of the code that fills it. */
interface PaneHandlers {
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
    /** Fits it in the room under the words and measures that box again: when the tank is laid out. */
    measure(): void;
    /** Closes it, the focus left where it is. Nothing when it is closed. */
    close(): void;
    /** Closed from inside: the focus goes back to the button that opened it. */
    leave(): void;
}

/** The panes under the words, one open at a time: opening one closes the one open. */
export interface Panes {
    /** The pane open now, if any. */
    shown(): Pane | undefined;
    /** A pane under the words that `button` opens and closes. Escape closes it, wherever the focus is: from inside,
     * the focus goes back to its button; anywhere else, it stays where it is. Taken first by what handles Escape on
     * the way down (a card the mouse brought, in attention.ts) or inside the pane (the report's question, report.ts);
     * a key that ends a composition is the field's. */
    add(button: HTMLElement, pane: HTMLElement, to: PaneHandlers): Pane;
}

/** The pane open in a group, if any. */
interface Group {
    shown?: Pane;
    /** A pane opened, closed or changed size: a fish's card takes its place again, though held still no frame runs. */
    moved(): void;
}

export function createPanes(moved: () => void): Panes {
    const group: Group = { moved };
    // Enter held presses once: a press moves the focus, to a question asked or a form just opened, and the key repeated
    // would answer it unread
    window.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && event.repeat) event.preventDefault();
    });
    return {
        shown: () => group.shown,
        add: (button, pane, to) => createPane(group, button, pane, to)
    };
}

/** A pane of this group (Panes.add). */
function createPane(group: Group, button: HTMLElement, pane: HTMLElement, to: PaneHandlers): Pane {
    let area: Box | undefined;
    // While it is open, the words over it may grow (a count on two lines, wider spacing), which moves it down: fitted
    // again in the room left. It grows with what it says (a maker's error, a report's answer): its box measured again,
    // its room left as it is. The pane sits inside the words, so a room set for them is told in the same frame
    const watch = new ResizeObserver((changed) => {
        if (changed.some(({ target }) => target !== pane)) self.measure();
        else area = areaOf(pane);
        group.moved();
    });
    const self: Pane = {
        isOpen: () => !pane.hidden,
        area: () => area,
        measure() {
            fitRoom(pane);
            area = areaOf(pane);
        },
        close() {
            if (pane.hidden) return;
            pane.hidden = true;
            button.setAttribute('aria-expanded', 'false');
            watch.disconnect();
            area = undefined;
            if (group.shown === self) group.shown = undefined;
            pane.parentElement?.removeAttribute('data-pane-open');
            to.closed?.();
            group.moved();
        },
        leave() {
            self.close();
            button.focus();
        }
    };
    const open = () => {
        group.shown?.close();
        to.opening();
        pane.hidden = false;
        button.setAttribute('aria-expanded', 'true');
        group.shown = self;
        // What hangs where the pane does (the hint, src/styles/tank/panes.css) goes under it
        pane.parentElement?.setAttribute('data-pane-open', '');
        self.measure();
        watch.observe(pane);
        const words = placeOf(pane)?.words;
        if (words) watch.observe(words);
        to.opened();
        group.moved();
    };

    button.addEventListener('click', () => (pane.hidden ? open() : self.close()));
    window.addEventListener('keydown', (event) => {
        if (pane.hidden || !isFreeEscape(event)) return;
        event.preventDefault();
        if (pane.contains(document.activeElement)) self.leave();
        else self.close();
    });
    return self;
}
