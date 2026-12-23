import { describe, expect, it } from 'vitest';
import { DAY_S, HOUR_S, windowEnd } from './time.ts';

describe('windowEnd', () => {
    it('ends a UTC hour or day at the next one, a moment on the edge included', () => {
        const halfPast = Date.UTC(2026, 11, 5, 12, 30);
        expect(windowEnd(halfPast, HOUR_S)).toBe(Date.UTC(2026, 11, 5, 13));
        expect(windowEnd(halfPast, DAY_S)).toBe(Date.UTC(2026, 11, 6));
        expect(windowEnd(Date.UTC(2026, 11, 5, 13), HOUR_S)).toBe(Date.UTC(2026, 11, 5, 14));
        expect(windowEnd(Date.UTC(2026, 11, 6) - 1, DAY_S)).toBe(Date.UTC(2026, 11, 6));
    });
});
