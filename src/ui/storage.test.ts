// The visitor's storage, refused: a browser may throw on the very access of `localStorage` (cookies blocked) or on a
// write (full, private window). The page falls back to its own state and never throws.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { motionPaused, pauseMotion, storedPause } from './motion.ts';
import { withStorage } from './storage.ts';

/** A `localStorage` that throws as soon as the page touches it, as a browser with storage blocked does. */
function blockAccess() {
    Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        get: () => {
            throw new DOMException('The operation is insecure.', 'SecurityError');
        }
    });
}

afterEach(() => {
    Reflect.deleteProperty(globalThis, 'localStorage');
    vi.unstubAllGlobals();
});

describe('withStorage', () => {
    it('gives what the callback gives while storage works', () => {
        vi.stubGlobal('localStorage', { getItem: (key: string) => `value of ${key}` });
        expect(withStorage((storage) => storage.getItem('a'))).toBe('value of a');
    });

    it('answers undefined, without throwing, when the access itself is refused', () => {
        blockAccess();
        const use = vi.fn((storage: Storage) => storage.getItem('a'));
        expect(withStorage(use)).toBeUndefined();
        expect(use).not.toHaveBeenCalled();
    });

    it('answers undefined, without throwing, when a write is refused', () => {
        vi.stubGlobal('localStorage', {
            setItem: () => {
                throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
            }
        });
        expect(withStorage((storage) => storage.setItem('a', '1'))).toBeUndefined();
    });
});

/** A page with its root classes and a listener of the pause event; the listener. */
function page() {
    const classes = new Set<string>();
    const paused = vi.fn();
    const events = new EventTarget();
    events.addEventListener('motionpause', paused);
    vi.stubGlobal('window', events);
    vi.stubGlobal('document', {
        documentElement: {
            classList: {
                contains: (name: string) => classes.has(name),
                toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name))
            }
        }
    });
    return paused;
}

describe('the pause, with storage blocked', () => {
    it('holds on this page and tells the page, though nothing is kept', () => {
        blockAccess();
        const told = page();
        expect(() => pauseMotion(true)).not.toThrow();
        expect(motionPaused()).toBe(true);
        expect(told).toHaveBeenCalledTimes(1);
        expect(() => pauseMotion(false)).not.toThrow();
        expect(motionPaused()).toBe(false);
        expect(storedPause()).toBeUndefined();
    });
});
