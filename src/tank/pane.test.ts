// A pane under the words (src/tank/pane.ts), on made-up elements, without a DOM library: its button opens and closes
// it, Escape closes it, and one pane is open at a time. The browser tests (e2e/tank-list.spec.ts,
// e2e/tank-maker.spec.ts) run it in the page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPane, shownPane } from './pane.ts';
import type { Pane } from './pane.ts';

/** The element that has the focus. */
let focused: Part | undefined;
const takeFocus = (part: Part) => {
    focused = part;
};

/** What a pane's code touches of an element: a button, a pane, or a control in one. */
class Part extends EventTarget {
    hidden = false;
    readonly offsetParent = null;
    readonly attributes = new Map<string, string>();
    readonly children: Part[] = [];
    setAttribute(name: string, value: string) {
        this.attributes.set(name, value);
    }
    focus() {
        takeFocus(this);
    }
    contains(other: unknown) {
        return other === this || this.children.includes(other as Part);
    }
}

beforeEach(() => {
    focused = undefined;
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('document', {
        get activeElement() {
            return focused ?? null;
        }
    });
    vi.stubGlobal('HTMLElement', Part);
});
afterEach(() => {
    shownPane()?.close();
    vi.unstubAllGlobals();
});

/** A closed pane with a control inside, its button, and what it told its owner, in order. */
function start() {
    const button = new Part();
    const pane = new Part();
    const control = new Part();
    pane.children.push(control);
    pane.hidden = true;
    const told: string[] = [];
    const shown: Pane = createPane(button as unknown as HTMLElement, pane as unknown as HTMLElement, {
        opening: () => told.push(`opening, ${pane.hidden ? 'hidden' : 'shown'}`),
        opened: () => told.push(`opened, ${pane.hidden ? 'hidden' : 'shown'}`),
        closed: () => told.push('closed')
    });
    return { button, pane, control, told, shown };
}

const click = (part: Part) => part.dispatchEvent(new Event('click'));
/** Escape pressed: taken already, or ending a composition, if asked. */
const escape = ({ taken = false, isComposing = false } = {}) => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), {
        key: 'Escape',
        isComposing,
        keyCode: 27
    });
    if (taken) event.preventDefault();
    window.dispatchEvent(event);
};

describe('a pane under the words', () => {
    it('opens from its button, built before it shows and focused once it does, and closes from it', () => {
        const { button, pane, told, shown } = start();
        click(button);
        expect([pane.hidden, button.attributes.get('aria-expanded')]).toEqual([false, 'true']);
        expect(told).toEqual(['opening, hidden', 'opened, shown']);
        expect(shownPane()).toBe(shown);
        click(button);
        expect([pane.hidden, button.attributes.get('aria-expanded')]).toEqual([true, 'false']);
        expect(told.at(-1)).toBe('closed');
        expect(shownPane()).toBeUndefined();
    });

    it('closes the one open when another opens, the focus left where it is', () => {
        const list = start();
        const maker = start();
        click(list.button);
        list.control.focus();
        click(maker.button);
        expect([list.pane.hidden, maker.pane.hidden]).toEqual([true, false]);
        expect(list.told.at(-1)).toBe('closed');
        expect(shownPane()).toBe(maker.shown);
        expect(focused).toBe(list.control);
    });

    it('closes on Escape from inside, the focus back on its button', () => {
        const { button, pane, control } = start();
        click(button);
        control.focus();
        escape();
        expect(pane.hidden).toBe(true);
        expect(focused).toBe(button);
    });

    it('closes on Escape from anywhere else, the focus left there', () => {
        const { button, pane } = start();
        const elsewhere = new Part();
        click(button);
        elsewhere.focus();
        escape();
        expect(pane.hidden).toBe(true);
        expect(focused).toBe(elsewhere);
    });

    it('stays open on an Escape taken before it, or one that ends a composition', () => {
        const { button, pane } = start();
        click(button);
        escape({ taken: true });
        escape({ isComposing: true });
        expect(pane.hidden).toBe(false);
    });

    it('does nothing when closed already', () => {
        const { told, shown } = start();
        shown.close();
        expect(told).toEqual([]);
    });
});
