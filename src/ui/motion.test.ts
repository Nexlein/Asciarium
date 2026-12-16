// The pause as stored: on, off, or unknown when the browser blocks storage, so the back button's resync
// (src/ui/bar.ts) never sets animations going again on a page the visitor paused. The site's ease out as read at
// runtime, the browser's own when the token is missing or no easing.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { easeOut, storedPause } from './motion.ts';

/** The visitor's storage; `null`: the browser blocks it. */
function storage(items: Record<string, string> | null) {
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => {
            if (!items) throw new DOMException('denied', 'SecurityError');
            return items[key] ?? null;
        }
    });
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('storedPause', () => {
    it('reads the pause the visitor left on', () => {
        storage({ 'motion-paused': '1' });
        expect(storedPause()).toBe(true);
    });

    it('reads no pause as off', () => {
        storage({});
        expect(storedPause()).toBe(false);
    });

    it('knows nothing when storage is blocked: not the same as off', () => {
        storage(null);
        expect(storedPause()).toBeUndefined();
    });
});

/** The page's --ease-out as `value`; an easing is what CSS takes: a cubic-bezier here. */
function token(value: string) {
    vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => value }));
    vi.stubGlobal('CSS', { supports: (_property: string, easing: string) => /^cubic-bezier\(.+\)$/.test(easing) });
}

describe('easeOut', () => {
    const element = {} as Element;

    it("reads the stylesheet's ease, trimmed", () => {
        token(' cubic-bezier(0.23, 1, 0.32, 1) ');
        expect(easeOut(element)).toBe('cubic-bezier(0.23, 1, 0.32, 1)');
    });

    it("falls back to the browser's ease out without the token, or with one that is no easing", () => {
        token('');
        expect(easeOut(element)).toBe('ease-out');
        token('cubic-bezer(0.23, 1, 0.32, 1)');
        expect(easeOut(element)).toBe('ease-out');
    });
});
