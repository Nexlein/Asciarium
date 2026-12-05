// The pause as stored: on, off, or unknown when the browser blocks storage, so the back button's resync
// (src/ui/bar.ts) never sets animations going again on a page the visitor paused.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { storedPause } from './motion.ts';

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
