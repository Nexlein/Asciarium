// The hint a first visit finds under the words: whether all it asks is done, by what the visitor did and whether the
// button to feed shows, and whether this browser put it away, remembered or not when storage is blocked; then the hint
// itself, on made-up elements without a DOM library, held still (the pause): shown once, never when done or put away,
// folded a moment after its last line or at once, the focus kept. The browser test (e2e/tank-hint.spec.ts) runs it in
// the page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HINT_KEY, allDone, createHint, putHintAway, wasHintPutAway } from './hint.ts';
import type { HintParts } from './hint.ts';

/** What a browser that blocks storage does on any use of it. */
function refuse(): never {
    throw new DOMException('denied', 'SecurityError');
}

/** The visitor's storage, its items as kept; `null`: the browser blocks it. */
function storage(items: Record<string, string> | null) {
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => (items ? (items[key] ?? null) : refuse()),
        setItem: (key: string, value: string) => (items ? (items[key] = value) : refuse())
    });
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('the hint done', () => {
    it('once a card was looked at and the fish fed, in any order', () => {
        expect(allDone(new Set(), true)).toBe(false);
        expect(allDone(new Set(['feed']), true)).toBe(false);
        expect(allDone(new Set(['look']), true)).toBe(false);
        expect(allDone(new Set(['feed', 'look']), true)).toBe(true);
    });

    it('once a card was looked at while there is no button to feed (reduced motion)', () => {
        expect(allDone(new Set(), false)).toBe(false);
        expect(allDone(new Set(['look']), false)).toBe(true);
    });
});

describe('the hint put away', () => {
    it('is remembered in this browser', () => {
        const items: Record<string, string> = {};
        storage(items);
        expect(wasHintPutAway()).toBe(false);
        putHintAway();
        expect(wasHintPutAway()).toBe(true);
    });

    it('reads anything else kept under its key as not put away', () => {
        storage({ [HINT_KEY]: 'no' });
        expect(wasHintPutAway()).toBe(false);
    });

    it('is not known when storage is blocked: the hint shows, and putting it away throws nothing', () => {
        storage(null);
        expect(wasHintPutAway()).toBe(false);
        expect(() => putHintAway()).not.toThrow();
    });
});

/** The element that has the focus. */
let focused: Part | undefined;
const takeFocus = (part: Part) => {
    focused = part;
};

/** What the hint's code touches of an element: the hint, a line, a button. */
class Part extends EventTarget {
    hidden = false;
    readonly classes = new Set<string>();
    readonly classList = { add: (name: string) => this.classes.add(name) };
    readonly inside: Part[] = [];
    contains(other: unknown) {
        return other === this || this.inside.includes(other as Part);
    }
    focus() {
        takeFocus(this);
    }
}

/** The hint in its page: hidden as built, Got it in it, and the words' buttons before it, the last one hidden. */
function page(feeds = () => true) {
    const hint = new Part();
    hint.hidden = true;
    const close = new Part();
    hint.inside.push(close);
    const buttons = [new Part(), new Part(), new Part()];
    const last = buttons[2];
    if (last) last.hidden = true;
    const lines = { look: new Part(), feed: new Part() };
    const parts = { hint, bubbles: [], lines, close, row: { querySelectorAll: () => buttons } };
    const changed = vi.fn();
    return {
        hint,
        close,
        buttons,
        lines,
        changed,
        shown: createHint(parts as unknown as HintParts, { feeds, changed })
    };
}

describe('the hint in the page', () => {
    let items: Record<string, string>;

    beforeEach(() => {
        vi.useFakeTimers();
        items = {};
        storage(items);
        focused = undefined;
        // Held still: no animation, so the hint shows and goes at once
        vi.stubGlobal('document', {
            documentElement: { classList: { contains: (name: string) => name === 'still' } },
            get activeElement() {
                return focused;
            }
        });
        vi.stubGlobal('window', { setTimeout: (run: () => void, wait: number) => setTimeout(run, wait) });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('asks for no food without the button to feed', () => {
        const { lines, shown } = page(() => false);
        shown.offer();
        expect(lines.feed.hidden).toBe(true);
    });

    it('shows once offered, the words laid out again; offered again, nothing more', () => {
        const { hint, changed, shown } = page();
        shown.offer();
        expect(hint.hidden).toBe(false);
        shown.offer();
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it('stays away in a browser that put it away', () => {
        items[HINT_KEY] = '1';
        const { hint, changed, shown } = page();
        shown.offer();
        expect(hint.hidden).toBe(true);
        expect(changed).not.toHaveBeenCalled();
    });

    it('never shows once all it says is done before it is offered, and is put away for the next visits', () => {
        const { hint, lines, shown } = page();
        shown.did('look');
        shown.did('feed');
        shown.offer();
        expect(hint.hidden).toBe(true);
        expect(lines.look.classes.has('hint-done')).toBe(true);
        expect(items[HINT_KEY]).toBe('1');
    });

    it('ticks a line, and folds a moment after the last: put away, the focus back on the last button shown', () => {
        const { hint, close, buttons, lines, shown } = page();
        shown.offer();
        focused = close;
        shown.did('look');
        expect(lines.look.classes.has('hint-done')).toBe(true);
        expect(lines.feed.classes.has('hint-done')).toBe(false);
        shown.did('feed');
        expect(hint.hidden).toBe(false);
        vi.advanceTimersByTime(1200);
        expect(hint.hidden).toBe(true);
        expect(items[HINT_KEY]).toBe('1');
        expect(focused).toBe(buttons[1]);
    });

    it('Got it folds it at once, nothing ticked; the focus stays where the visitor put it, out of the hint', () => {
        const { hint, close, buttons, shown } = page();
        shown.offer();
        const elsewhere = new Part();
        focused = elsewhere;
        close.dispatchEvent(new Event('click'));
        expect(hint.hidden).toBe(true);
        expect(items[HINT_KEY]).toBe('1');
        expect(focused).toBe(elsewhere);
        expect(buttons.some((button) => button === focused)).toBe(false);
    });

    it('stays when the motion allowed comes back before it folds: the line for food asks again', () => {
        let feeds = true;
        const { hint, lines, shown } = page(() => feeds);
        shown.offer();
        shown.did('look');
        feeds = false;
        shown.sync();
        vi.advanceTimersByTime(500);
        feeds = true;
        shown.sync();
        vi.advanceTimersByTime(5000);
        expect([hint.hidden, lines.feed.hidden]).toEqual([false, false]);
        expect(wasHintPutAway()).toBe(false);
    });

    it('folds when the motion allowed changes and leaves nothing to do: feeding gone with reduced motion', () => {
        let feeds = true;
        const { hint, lines, changed, shown } = page(() => feeds);
        shown.offer();
        expect(lines.feed.hidden).toBe(false);
        shown.did('look');
        vi.advanceTimersByTime(5000);
        expect(hint.hidden).toBe(false);
        feeds = false;
        shown.sync();
        expect(lines.feed.hidden).toBe(true);
        expect(changed).toHaveBeenCalledTimes(2);
        vi.advanceTimersByTime(1200);
        expect(hint.hidden).toBe(true);
    });
});
