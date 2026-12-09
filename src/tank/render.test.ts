import { describe, expect, it } from 'vitest';
import { nameShift, beatPlace, waveOf } from './render.ts';

describe("the name under the visitor's own fish", () => {
    const room = 390;

    it('stays where it is, centred under its fish, away from the sides', () => {
        expect(nameShift(100, 80, room)).toBe(0);
    });

    it('moves right, 8 pixels clear of the left side, when its fish swims there', () => {
        expect(nameShift(-30, 80, room)).toBe(38);
        expect(nameShift(5, 80, room)).toBe(3);
    });

    it('moves left, 8 pixels clear of the right side, when its fish swims there', () => {
        expect(nameShift(330, 80, room)).toBe(-28);
    });

    it('does not move with 8 pixels to spare on each side', () => {
        expect(nameShift(8, 80, room)).toBe(0);
        expect(nameShift(302, 80, room)).toBe(0);
    });
});

/** Each character's place in the wave of a swimming fish of `count` characters. */
const along = (count: number, facing: 'right' | 'left') =>
    Array.from({ length: count }, (_, at) => waveOf(at, count, facing));

describe("a swimming fish's wave", () => {
    it('starts at the head and grows to the tail: the head barely moves, the tail most', () => {
        const right = along(8, 'right');
        expect(right[7]).toEqual({ reach: 0.15, lag: 0 });
        expect(right[0]?.reach).toBeCloseTo(1, 9);
        for (let at = 1; at < 8; at++) {
            expect(right[at]?.reach).toBeLessThan(right[at - 1]?.reach ?? 0);
            expect(right[at]?.lag).toBeLessThan(right[at - 1]?.lag ?? 0);
        }
    });

    it('runs the other way for a fish facing left', () => {
        expect(along(8, 'left')).toEqual(along(8, 'right').toReversed());
    });

    it('reaches the tail a tenth of a beat later at each character', () => {
        expect(waveOf(0, 5, 'left').lag).toBe(0);
        expect(waveOf(3, 5, 'left').lag).toBeCloseTo((3 * 2 * Math.PI) / 10, 9);
    });

    it('moves a fish of one character as a head', () => {
        expect(waveOf(0, 1, 'right')).toEqual({ reach: 0.15, lag: 0 });
    });
});

describe("a swimming fish's wave, as drawn", () => {
    const place = (2 * Math.PI) / 12;

    it('moves on in twelve places a beat, staying at each until the next', () => {
        expect(beatPlace(0)).toBe(0);
        expect(beatPlace(place * 0.99)).toBe(0);
        expect(beatPlace(place * 1.01)).toBeCloseTo(place, 9);
        expect(beatPlace(place * 11.5)).toBeCloseTo(place * 11, 9);
    });

    it('comes back to the start of a beat, however long the fish has swum', () => {
        expect(beatPlace(2 * Math.PI * 1000 + place * 3.5)).toBeCloseTo(place * 3, 6);
    });
});
