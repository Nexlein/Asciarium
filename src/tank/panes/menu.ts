// A small menu that a button opens beside it (docs/adr/0087-share-and-take-a-fish-away.md): a few buttons on a pane of
// glass, over everything, in the browser's own popover: a press elsewhere or Escape closes it, the focus goes back to
// its button, and its buttons follow that one in the Tab order.
import type { Rows } from '../pixel-art/rows.ts';
import { bracket, pillIcon } from './pill.ts';

/** One of a menu's buttons, and what it does: the menu closes first. */
interface Choice {
    icon: Rows;
    word: string;
    act: () => void;
}

/** Whether this browser has popovers (docs/architecture.md, "Browsers"). */
const hasPopovers = (): boolean => 'popover' in HTMLElement.prototype;

/** The menu last opened and its button, until it closes: one at a time, as the browser keeps them. */
let open: { menu: HTMLElement; button: HTMLElement } | undefined;

/** Whether a menu is open: Escape is its own then (isFreeEscape in pane.ts). One taken out of the page with its button
 * is not. */
export const menuIsOpen = (): boolean => open?.menu.isConnected ?? false;

/** Closes the menu that is open, if any, on a press there, unless on it or on its button: whether it did. The browser
 * does too, but an iPhone's from before 2025. */
export function closeMenu(pressed: Element): boolean {
    if (!open || !menuIsOpen() || open.menu.contains(pressed) || open.button.contains(pressed)) return false;
    open.menu.hidePopover();
    return true;
}

/** How high a menu may be for each of its choices, in em of the page's text: as a finger needs them, and its edges. */
const CHOICE_ROOM = 3.2;

/** A choice's button, which closes its menu first. */
function choiceOf({ icon, word, act }: Choice, isQuiet: boolean, close: () => void): HTMLElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pill';
    button.append(bracket(), pillIcon(icon), word, bracket());
    if (isQuiet) {
        button.tabIndex = -1;
        button.addEventListener('mousedown', (event) => event.preventDefault());
    }
    button.addEventListener('click', () => {
        close();
        act();
    });
    return button;
}

/** Puts this menu, of so many choices, under its button, or over it where the window has no room there but has more
 * above; it scrolls with the page (src/styles/tank/menu.css). */
function place(menu: HTMLElement, button: HTMLElement, choices: number): void {
    const { left, top, bottom, width } = button.getBoundingClientRect();
    const em = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    const under = window.innerHeight - bottom;
    const room = choices * CHOICE_ROOM * em;
    const isOver = under < room && top > under && top + window.scrollY > room;
    menu.classList.toggle('menu-over', isOver);
    menu.style.setProperty('--x', `${(left + width / 2 + window.scrollX).toFixed(1)}px`);
    menu.style.setProperty('--y', `${((isOver ? top : bottom) + window.scrollY).toFixed(1)}px`);
}

/** Hangs this menu on its button, after it in the page. `opening` names it as it opens, or gives nothing and it stays
 * shut. `isQuiet`: for a mouse or a finger alone, out of the Tab order, a press leaving the focus where it was. None in
 * a browser without popovers: the button does the first choice. */
export function hangMenu(
    button: HTMLButtonElement,
    choices: readonly [Choice, ...Choice[]],
    { opening, isQuiet = false }: { opening: () => string | undefined; isQuiet?: boolean }
): HTMLElement | undefined {
    if (!hasPopovers()) {
        button.addEventListener('click', () => {
            if (opening() !== undefined) choices[0].act();
        });
        return undefined;
    }
    const menu = document.createElement('div');
    menu.className = 'menu glass';
    menu.popover = 'auto';
    menu.setAttribute('role', 'group');
    menu.append(...choices.map((choice) => choiceOf(choice, isQuiet, () => menu.hidePopover())));
    menu.addEventListener('beforetoggle', (event) => {
        const opens = event.newState === 'open';
        const name = opens ? opening() : '';
        if (name === undefined) return event.preventDefault();
        // The browser says so to a screen reader; here for the styles
        button.setAttribute('aria-expanded', String(opens));
        if (!opens) {
            // Another may have opened first: the browser closes this one for it
            if (open?.menu === menu) open = undefined;
            return;
        }
        open = { menu, button };
        menu.setAttribute('aria-label', name);
        place(menu, button, choices.length);
    });
    button.popoverTargetElement = menu;
    button.after(menu);
    return menu;
}
