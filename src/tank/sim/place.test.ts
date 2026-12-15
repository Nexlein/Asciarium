import { describe, expect, it } from 'vitest';
import { clamp } from './place.ts';

describe('a value kept in a range', () => {
    it('stays inside, takes the nearest end outside, and the low end when there is no room', () => {
        expect([clamp(5, 0, 10), clamp(-3, 0, 10), clamp(12, 0, 10)]).toEqual([5, 0, 10]);
        expect(clamp(5, 12, 10)).toBe(12);
    });
});
