// The tank's frames (src/tank/loop.ts), on a made-up page without a DOM library: one observer says whether the tank
// is on screen, and that one change both wakes the frames and tells the seabed; a hidden page stops both. The browser
// tests (e2e/tank-still.spec.ts) run it in the page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runWhileShown } from './loop.ts';

/** The observers made, each with what it is told. */
let observers: ((entries: { isIntersecting: boolean }[]) => void)[] = [];
/** The frames asked for, not run yet. */
let frames: ((now: number) => void)[] = [];
/** The page, its listeners and whether it is hidden. */
const page = Object.assign(new EventTarget(), {
    hidden: false,
    documentElement: { classList: { contains: () => false } }
});

beforeEach(() => {
    observers = [];
    frames = [];
    page.hidden = false;
    vi.stubGlobal(
        'IntersectionObserver',
        class {
            constructor(told: (entries: { isIntersecting: boolean }[]) => void) {
                observers.push(told);
            }
            observe() {}
        }
    );
    vi.stubGlobal('document', page);
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    vi.stubGlobal('requestAnimationFrame', (next: (now: number) => void) => frames.push(next));
});
afterEach(() => {
    vi.unstubAllGlobals();
});

/** Runs the frames asked for so far, at this time; the frames they ask for wait for the next call. */
function runFrames(now: number) {
    const due = frames;
    frames = [];
    for (const next of due) next(now);
}

/** The loop on a tank, with the frames it ran and what the seabed was told. */
function start() {
    const ran: number[] = [];
    const shown: boolean[] = [];
    const wake = runWhileShown(
        {} as HTMLElement,
        (seconds) => ran.push(seconds),
        (sight) => shown.push(sight)
    );
    return { wake, ran, shown };
}

describe('the tank in sight', () => {
    it('is watched by one observer, whose change both tells the seabed and wakes the frames', () => {
        const { wake, ran, shown } = start();
        expect(observers).toHaveLength(1);
        observers[0]?.([{ isIntersecting: false }]);
        wake();
        expect(shown).toEqual([false]);
        expect(frames).toHaveLength(0);
        observers[0]?.([{ isIntersecting: false }, { isIntersecting: true }]);
        expect(shown).toEqual([false, true]);
        runFrames(1000);
        runFrames(1500);
        expect(ran).toEqual([0, 0.5]);
    });

    it('rests with the page hidden, the seabed told, and starts again once it shows', () => {
        const { wake, ran, shown } = start();
        wake();
        runFrames(1000);
        page.hidden = true;
        page.dispatchEvent(new Event('visibilitychange'));
        runFrames(1500);
        expect([shown, ran, frames.length]).toEqual([[false], [0], 0]);
        page.hidden = false;
        page.dispatchEvent(new Event('visibilitychange'));
        runFrames(9000);
        expect([shown, ran]).toEqual([
            [false, true],
            [0, 0]
        ]);
    });
});
