// The shooting star's flight (descent-view.ts): either way, drawn within its ranges; the rain's drops, leaning alike
// either way. The browser tests (e2e/tank-descent.spec.ts) fly it in the page.
import { describe, expect, it } from 'vitest';
import { dropGlyph, meteorFlight } from './descent-view.ts';
import { seeded } from '../world/chance.ts';

describe('a shooting star', () => {
    const flights = Array.from({ length: 200 }, (_, seed) => meteorFlight(seeded(seed)));

    it('flies either way, its tail behind its head, its slant down the way it flies', () => {
        const right = flights.filter(({ text }) => text === '----*');
        const left = flights.filter(({ text }) => text === '*----');
        expect(right.length + left.length).toBe(flights.length);
        // About half each way
        expect(right.length).toBeGreaterThan(70);
        expect(left.length).toBeGreaterThan(70);
        for (const { translate, rotate } of right) {
            expect(translate).toMatch(/^\d/);
            expect(rotate).toBeGreaterThan(0);
        }
        for (const { translate, rotate } of left) {
            expect(translate).toMatch(/^-\d/);
            expect(rotate).toBeLessThan(0);
        }
    });

    it('starts from the side it leaves, mirrored, and flies within its ranges', () => {
        for (const { across, top, wait, took, translate, rotate, text } of flights) {
            const [along, down] = translate.split(' ').map((rem) => Number.parseFloat(rem));
            expect(Math.abs(along!)).toBeGreaterThanOrEqual(10);
            expect(Math.abs(along!)).toBeLessThanOrEqual(18);
            expect(down).toBeGreaterThanOrEqual(2);
            expect(down).toBeLessThanOrEqual(6);
            // The slant matches the flight
            expect(Math.abs(rotate)).toBeCloseTo((Math.atan2(down!, Math.abs(along!)) * 180) / Math.PI, 1);
            const [least, most] = text === '----*' ? [0.1, 0.6] : [0.4, 0.9];
            expect(across).toBeGreaterThanOrEqual(least);
            expect(across).toBeLessThanOrEqual(most);
            expect(top).toBeGreaterThanOrEqual(8);
            expect(top).toBeLessThanOrEqual(30);
            expect(wait).toBeGreaterThanOrEqual(0.3);
            expect(wait).toBeLessThanOrEqual(1.1);
            expect(took).toBeGreaterThanOrEqual(0.6);
            expect(took).toBeLessThanOrEqual(1);
        }
    });

    it('flies as it always did at the middle of each range: down to the right, 14 rem by 4, in 0.8 seconds', () => {
        expect(meteorFlight(() => 0.5)).toMatchObject({ translate: '14.00rem 4.00rem', took: 0.8, text: '----*' });
    });
});

describe('a rain drop', () => {
    it('leans alike either way, straight down between, and as it always did at the middle of the slant', () => {
        for (const slant of [0, 0.05, 0.1, 0.12, 0.2, 0.35]) {
            const [left, right] = [dropGlyph(-slant), dropGlyph(slant)];
            expect(left === '|').toBe(right === '|');
        }
        expect(dropGlyph(0.1)).toBe('|');
        expect(dropGlyph(0.2)).toBe('\\');
        expect(dropGlyph(-0.2)).toBe('/');
        // The middle of the old range, -0.125
        expect(dropGlyph(-0.125)).toBe('/');
    });
});
