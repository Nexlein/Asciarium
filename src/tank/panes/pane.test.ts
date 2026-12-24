// A pane under the words (src/tank/panes/pane.ts), on made-up elements, without a DOM library: its button opens and
// closes it, Escape closes it, one pane is open at a time, and it measures itself again when it grows. The browser
// tests (e2e/tank-list.spec.ts, e2e/tank-maker.spec.ts) run it in the page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { busyWhile, createPanes, focusFree } from './pane.ts';
import type { Pane, Panes } from './pane.ts';

/** The element that has the focus. */
let focused: Part | undefined;
const takeFocus = (part: Part) => {
    focused = part;
};

/** What a pane's code touches of an element: a button, a pane, a control in one, or the words and the tank it hangs
 * in, laid out. */
class Part extends EventTarget {
    hidden = false;
    offsetParent: Part | null = null;
    offsetLeft = 0;
    offsetTop = 0;
    offsetWidth = 0;
    offsetHeight = 0;
    clientHeight = 0;
    readonly properties = new Map<string, string>();
    readonly style = { setProperty: (name: string, value: string) => this.properties.set(name, value) };
    readonly attributes = new Map<string, string>();
    readonly children: Part[] = [];
    parentElement: Part | null = null;
    setAttribute(name: string, value: string) {
        this.attributes.set(name, value);
    }
    removeAttribute(name: string) {
        this.attributes.delete(name);
    }
    focus() {
        takeFocus(this);
    }
    contains(other: unknown) {
        return other === this || this.children.includes(other as Part);
    }
}

/** A ResizeObserver: what it watches, and what it calls when one changes size. */
class Watcher {
    static all: Watcher[] = [];
    readonly parts = new Set<Part>();
    readonly changed: (entries: { target: Part }[]) => void;
    constructor(changed: (entries: { target: Part }[]) => void) {
        this.changed = changed;
        Watcher.all.push(this);
    }
    observe(part: Part) {
        this.parts.add(part);
    }
    disconnect() {
        this.parts.clear();
    }
}
/** This part changed size: what watches it is told. */
const resized = (part: Part) =>
    Watcher.all.filter(({ parts }) => parts.has(part)).forEach(({ changed }) => changed([{ target: part }]));

/** The panes of each test: one open at a time. */
let panes: Panes;
/** Told each time one opens, closes or changes size. */
const moved = vi.fn();

beforeEach(() => {
    moved.mockReset();
    focused = undefined;
    Watcher.all = [];
    vi.stubGlobal('ResizeObserver', Watcher);
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('document', {
        get activeElement() {
            return focused ?? null;
        }
    });
    vi.stubGlobal('HTMLElement', Part);
    panes = createPanes(moved);
});
afterEach(() => {
    panes.shown()?.close();
    vi.unstubAllGlobals();
});

/** A closed pane with a control inside, under words that all panes share, its button, and what it told its owner, in
 * order. */
const under = new Part();
function start() {
    const button = new Part();
    const pane = new Part();
    pane.parentElement = under;
    const control = new Part();
    pane.children.push(control);
    pane.hidden = true;
    const told: string[] = [];
    const shown: Pane = panes.add(button as unknown as HTMLElement, pane as unknown as HTMLElement, {
        opening: () => told.push(`opening, ${pane.hidden ? 'hidden' : 'shown'}`),
        opened: () => told.push(`opened, ${pane.hidden ? 'hidden' : 'shown'}`),
        closed: () => told.push('closed')
    });
    return { button, pane, control, told, shown };
}

const click = (part: Part) => part.dispatchEvent(new Event('click'));
/** Enter pressed, or repeated as it is held: whether the page keeps it from pressing what has the focus. */
const enter = (repeat: boolean) => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key: 'Enter', repeat });
    window.dispatchEvent(event);
    return event.defaultPrevented;
};
/** Escape pressed: taken already, or ending a composition (in Safari, only by its key code 229), if asked. */
const escape = ({ taken = false, isComposing = false, keyCode = 27 } = {}) => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), {
        key: 'Escape',
        isComposing,
        keyCode
    });
    if (taken) event.preventDefault();
    window.dispatchEvent(event);
    return event;
};

describe('a pane under the words', () => {
    it('opens from its button, built before it shows and focused once it does, the words marked; closes from it', () => {
        const { button, pane, told, shown } = start();
        click(button);
        expect([pane.hidden, button.attributes.get('aria-expanded')]).toEqual([false, 'true']);
        expect(told).toEqual(['opening, hidden', 'opened, shown']);
        expect(panes.shown()).toBe(shown);
        expect(under.attributes.has('data-pane-open')).toBe(true);
        click(button);
        expect([pane.hidden, button.attributes.get('aria-expanded')]).toEqual([true, 'false']);
        expect(told.at(-1)).toBe('closed');
        expect(panes.shown()).toBeUndefined();
        expect(under.attributes.has('data-pane-open')).toBe(false);
    });

    it('says when it opens, grows and closes, its box measured, for a card to step aside though no frame runs', () => {
        const { button, pane, shown } = start();
        const words = Object.assign(new Part(), { offsetParent: new Part() });
        Object.assign(pane, { offsetParent: words, offsetTop: 80, offsetHeight: 200 });
        const heights: (number | undefined)[] = [];
        moved.mockImplementation(() => heights.push(shown.area()?.height));
        click(button);
        pane.offsetHeight = 230;
        resized(pane);
        click(button);
        expect(heights).toEqual([280, 310, undefined]);
    });

    it('closes the one open when another opens, the focus left where it is', () => {
        const list = start();
        const maker = start();
        click(list.button);
        list.control.focus();
        click(maker.button);
        expect([list.pane.hidden, maker.pane.hidden]).toEqual([true, false]);
        expect(under.attributes.has('data-pane-open')).toBe(true);
        expect(list.told.at(-1)).toBe('closed');
        expect(panes.shown()).toBe(maker.shown);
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
        escape({ keyCode: 229 });
        expect(pane.hidden).toBe(false);
    });

    it('takes the Escape it handles, so the page does not', () => {
        const { button } = start();
        click(button);
        expect(escape().defaultPrevented).toBe(true);
    });

    it('lets Enter press once, however long it is held: the focus it moved would take the next press', () => {
        start();
        expect([enter(false), enter(true), enter(true)]).toEqual([false, true, true]);
    });

    it('has no area once closed', () => {
        const { button, pane, shown } = start();
        const tank = Object.assign(new Part(), { clientHeight: 600 });
        const words = Object.assign(new Part(), { offsetParent: tank, offsetWidth: 300 });
        Object.assign(pane, { offsetParent: words, offsetHeight: 200 });
        click(button);
        expect(shown.area()).toBeDefined();
        click(button);
        expect(shown.area()).toBeUndefined();
    });

    it('takes the pane wider than the words for the width of its area', () => {
        const { button, pane, shown } = start();
        const tank = Object.assign(new Part(), { clientHeight: 600 });
        const words = Object.assign(new Part(), { offsetParent: tank, offsetWidth: 300 });
        Object.assign(pane, { offsetParent: words, offsetLeft: 50, offsetWidth: 280, offsetHeight: 200 });
        click(button);
        expect(shown.area()?.width).toBe(330);
    });

    it('lets a late answer move the focus from the page, the button or the pane, not from elsewhere', () => {
        const { button, pane, control } = start();
        const elsewhere = new Part();
        const free = () => focusFree(pane as unknown as HTMLElement, button as unknown as HTMLElement);
        expect(free()).toBe(true);
        button.focus();
        expect(free()).toBe(true);
        control.focus();
        expect(free()).toBe(true);
        elsewhere.focus();
        expect(free()).toBe(false);
    });

    it('measures itself again when it grows while open (an error, an answer), and stops watching once closed', () => {
        const { button, pane, shown } = start();
        const tank = Object.assign(new Part(), { clientHeight: 600 });
        const words = Object.assign(new Part(), {
            offsetParent: tank,
            offsetLeft: 20,
            offsetTop: 40,
            offsetWidth: 300
        });
        Object.assign(pane, { offsetParent: words, offsetTop: 80, offsetWidth: 280, offsetHeight: 200 });
        click(button);
        expect(shown.area()).toEqual({ left: 20, top: 40, width: 300, height: 280 });
        expect(pane.properties.get('--room')).toBe('480px');
        pane.offsetHeight = 230;
        resized(pane);
        expect(shown.area()?.height).toBe(310);
        click(button);
        expect(Watcher.all.some(({ parts }) => parts.has(pane))).toBe(false);
    });

    it('keeps its room when it grows: the room sets its height, so setting it there would make it grow again', () => {
        const { button, pane, shown } = start();
        const tank = Object.assign(new Part(), { clientHeight: 600 });
        const words = Object.assign(new Part(), { offsetParent: tank, offsetTop: 40 });
        Object.assign(pane, { offsetParent: words, offsetTop: 80, offsetHeight: 200 });
        click(button);
        tank.clientHeight = 700;
        pane.offsetHeight = 230;
        resized(pane);
        expect(pane.properties.get('--room')).toBe('480px');
        expect(shown.area()?.height).toBe(310);
        shown.measure();
        expect(pane.properties.get('--room')).toBe('580px');
    });

    it('fits its room again when the words over it grow and move it down (a count on two lines)', () => {
        const { button, pane, shown } = start();
        const tank = Object.assign(new Part(), { clientHeight: 600 });
        const words = Object.assign(new Part(), { offsetParent: tank, offsetTop: 40 });
        Object.assign(pane, { offsetParent: words, offsetTop: 80, offsetHeight: 200 });
        click(button);
        pane.offsetTop = 100;
        resized(words);
        expect(pane.properties.get('--room')).toBe('460px');
        expect(shown.area()?.height).toBe(300);
        click(button);
        expect(Watcher.all.some(({ parts }) => parts.has(words))).toBe(false);
    });

    it('does nothing when closed already', () => {
        const { told, shown } = start();
        shown.close();
        expect(told).toEqual([]);
    });
});

describe('one send at a time from a button', () => {
    const button = new Part();
    const busyWith = (run: () => Promise<string> | undefined) => busyWhile(button as unknown as Element, run);

    it('sends, reads as unavailable till the send ends, and ignores a second press meanwhile', async () => {
        const answer = Promise.withResolvers<string>();
        const first = busyWith(() => answer.promise);
        expect(button.attributes.get('aria-disabled')).toBe('true');
        const second = vi.fn(() => Promise.resolve('again'));
        expect(busyWith(second)).toBe(undefined);
        expect(second).not.toHaveBeenCalled();
        answer.resolve('sent');
        await expect(first).resolves.toBe('sent');
        expect(button.attributes.has('aria-disabled')).toBe(false);
        await expect(busyWith(second)).resolves.toBe('again');
    });

    it('is free again when the send throws', async () => {
        await expect(busyWith(() => Promise.reject(new Error('offline')))).rejects.toThrow('offline');
        expect(button.attributes.has('aria-disabled')).toBe(false);
        await expect(busyWith(() => Promise.resolve('sent'))).resolves.toBe('sent');
    });

    it('marks nothing when the send declines: the next press sends', async () => {
        expect(busyWith(() => undefined)).toBe(undefined);
        expect(button.attributes.has('aria-disabled')).toBe(false);
        await expect(busyWith(() => Promise.resolve('sent'))).resolves.toBe('sent');
    });

    it('marks nothing when the send throws before it starts: the next press sends', async () => {
        expect(() =>
            busyWith(() => {
                throw new Error('no fields');
            })
        ).toThrow('no fields');
        expect(button.attributes.has('aria-disabled')).toBe(false);
        await expect(busyWith(() => Promise.resolve('sent'))).resolves.toBe('sent');
    });
});
