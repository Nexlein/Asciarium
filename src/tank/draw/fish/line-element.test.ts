import { describe, expect, it } from 'vitest';
import { PLAIN_SWIM } from '../../world/personality.ts';
import { beatPlace, bendOf, leanOf, swingOf, waveOf } from './line-element.ts';

/** The waves of the nine characters of a fish whose head is `head` of them. */
const wavesOf = (facing: 'right' | 'left', head: number) =>
    Array.from({ length: 9 }, (_, at) => waveOf(at, 9, facing, PLAIN_SWIM.body, head));
/** The wave of a character of a fish of the plain body, its head one character. */
const plainWave = (at: number, count: number, facing: 'right' | 'left', body = PLAIN_SWIM.body) =>
    waveOf(at, count, facing, body, 1);
/** Each character's place in the wave of a swimming fish of `count` characters. */
const along = (count: number, facing: 'right' | 'left') =>
    Array.from({ length: count }, (_, at) => plainWave(at, count, facing));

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
        expect(plainWave(0, 5, 'left').lag).toBe(0);
        expect(plainWave(3, 5, 'left').lag).toBeCloseTo((3 * 2 * Math.PI) / 10, 9);
    });

    it('moves a fish of one character as a head', () => {
        expect(plainWave(0, 1, 'right')).toEqual({ reach: 0.15, lag: 0 });
    });

    it("follows the fish's own body: its head's share, and a wave every `span` characters", () => {
        const eel = { head: 0.5, growth: 1, span: 4, sway: 0.15 };
        expect(plainWave(7, 8, 'right', eel)).toEqual({ reach: 0.5, lag: 0 });
        expect(plainWave(0, 8, 'right', eel).reach).toBeCloseTo(1, 9);
        expect(plainWave(5, 8, 'right', eel).lag).toBeCloseTo(Math.PI, 9);
    });

    it('moves a head of several characters in one piece, as the last of them, both ways', () => {
        const [right, alone] = [wavesOf('right', 3), wavesOf('right', 1)];
        expect(right.slice(6)).toEqual([alone[6], alone[6], alone[6]]);
        expect(right.slice(0, 6)).toEqual(alone.slice(0, 6));
        expect(wavesOf('left', 3)).toEqual(right.toReversed());
    });
});

describe("a swimming fish's lean", () => {
    it("leans its characters with the wave's slope: a few degrees for the plain body, more for a steeper wave", () => {
        const plain = leanOf(PLAIN_SWIM.body, 10, 'right');
        expect(plain).toBeGreaterThan(2);
        expect(plain).toBeLessThan(6);
        expect(leanOf({ ...PLAIN_SWIM.body, span: 5 }, 10, 'right')).toBeGreaterThan(plain);
        expect(leanOf({ ...PLAIN_SWIM.body, sway: 0.14 }, 10, 'right')).toBeGreaterThan(plain);
    });

    it('leans 15 degrees at most, the other way facing left, and less on a short fish', () => {
        const eel = { head: 0.5, growth: 1, span: 4, sway: 0.17 };
        expect(leanOf(eel, 12, 'right')).toBe(15);
        expect(leanOf(eel, 12, 'left')).toBe(-15);
        expect(leanOf(eel, 5, 'right')).toBe(7.5);
    });
});

describe("the bend of a swimming fish's drawing", () => {
    const { body } = PLAIN_SWIM;
    const bends = (facing: 'right' | 'left') => Array.from({ length: 9 }, (_, at) => bendOf(at, 9, facing, body, 3));

    it('grows to the tail, as steep as the wave between two characters there; none on the head, both ways', () => {
        const right = bends('right');
        expect(right.slice(6)).toEqual([0, 0, 0]);
        for (let at = 1; at < 6; at++) expect(right[at]).toBeLessThan(right[at - 1]!);
        // The tail's rise from one hundredth of a character to the next, at the wave's steepest, over their width
        const step = body.sway * Math.sin((0.01 * 2 * Math.PI) / body.span);
        expect(right[0]).toBeCloseTo(step / (0.01 * 0.6), 3);
        expect(bends('left')).toEqual(right.toReversed());
    });
});

describe("a swimming fish's swing", () => {
    it('waves gently at rest, fully at cruise, a little more as it darts, in tenths', () => {
        expect(swingOf(0)).toBe(0.3);
        expect(swingOf(1)).toBe(1);
        expect(swingOf(3)).toBe(1.3);
        expect(swingOf(0.42)).toBe(0.6);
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
