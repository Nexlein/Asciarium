import { describe, expect, it } from 'vitest';
import { readFishNumber } from './fish-number.ts';

describe('readFishNumber', () => {
    it('reads a number as an address writes it', () => {
        expect(['0', '7', '42', '9999999999'].map(readFishNumber)).toEqual([0, 7, 42, 9_999_999_999]);
    });

    it('reads nothing else, so one number has one address', () => {
        const others = ['', '01', '00', '-1', '+1', '1.0', '1e3', '0x1', ' 1', '1 ', '12345678901', 'a'];
        expect(others.map(readFishNumber)).toEqual(others.map(() => undefined));
    });
});
