// Whether this browser saw the page arrive today (src/tank/arrived-today.ts): once a day by the visitor's clock, and
// never known when storage is blocked. What it changes on the page: e2e/tank-descent.spec.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ARRIVED_KEY, arrivedToday, rememberArrival } from './arrived-today.ts';

const kept = new Map<string, string>();
/** What a browser that blocks storage does on any use of it. */
const blocked = () => {
    throw new DOMException('The operation is insecure.', 'SecurityError');
};

beforeEach(() => {
    kept.clear();
    vi.useFakeTimers({ now: new Date(2026, 11, 30, 9) });
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => kept.get(key) ?? null,
        setItem: (key: string, value: string) => kept.set(key, value)
    });
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('arrivedToday', () => {
    it('is false on a first visit, then true until the visitor’s midnight', () => {
        expect(arrivedToday()).toBe(false);
        rememberArrival();
        expect(arrivedToday()).toBe(true);
        vi.setSystemTime(new Date(2026, 11, 30, 23, 59, 59));
        expect(arrivedToday()).toBe(true);
        vi.setSystemTime(new Date(2026, 11, 31, 0, 0, 1));
        expect(arrivedToday()).toBe(false);
    });

    it('is false on the same day of another year, and whatever else the key holds', () => {
        rememberArrival();
        vi.setSystemTime(new Date(2027, 11, 30, 9));
        expect(arrivedToday()).toBe(false);
        kept.set(ARRIVED_KEY, '1');
        expect(arrivedToday()).toBe(false);
    });

    it('keeps the day and nothing more', () => {
        rememberArrival();
        expect([...kept]).toEqual([[ARRIVED_KEY, 'Wed Dec 30 2026']]);
    });

    it('is not known when storage is blocked: in full each time, and nothing thrown', () => {
        vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
        expect(rememberArrival).not.toThrow();
        expect(arrivedToday()).toBe(false);
    });
});
