// The shooting star's flight (descent-view.ts): either way, drawn within its ranges, a phone's shorter; the rain's
// drops, leaning alike either way; the moon's dark side. The browser tests (e2e/tank-descent.spec.ts) show them in the
// page.
import { describe, expect, it } from 'vitest';
import { dropGlyph, meteorFlight, moonShade } from './descent-view.ts';
import { seeded } from '../world/chance.ts';
import type { Screen } from '../world/screen-kind.ts';

/** Each screen's ranges: where a star starts from its side, and how far it flies, in rem. */
const RANGES: Record<Screen, { across: [number, number]; along: [number, number] }> = {
    wide: { across: [0.1, 0.6], along: [10, 18] },
    phone: { across: [0.1, 0.5], along: [6, 10] }
};

/** The narrowest phone sky, in rem (360 px). */
const PHONE_SKY = 22.5;

describe.each(['wide', 'phone'] as const)('a shooting star on a %s screen', (screen) => {
    const flights = Array.from({ length: 200 }, (_, seed) => meteorFlight(seeded(seed), screen));

    it('flies either way, its tail behind its head, its slant down the way it flies', () => {
        const right = flights.filter((flight) => !flight.left);
        const left = flights.filter((flight) => flight.left);
        // About half each way
        expect(right.length).toBeGreaterThan(70);
        expect(left.length).toBeGreaterThan(70);
        for (const { translate, rotate, text } of right) {
            expect(text).toBe('----*');
            expect(translate).toMatch(/^\d/);
            expect(rotate).toBeGreaterThan(0);
        }
        for (const { translate, rotate, text } of left) {
            expect(text).toBe('*----');
            expect(translate).toMatch(/^-\d/);
            expect(rotate).toBeLessThan(0);
        }
    });

    it('starts from the side it leaves, mirrored, and flies within its ranges', () => {
        const { across: start, along: far } = RANGES[screen];
        for (const { left, across, top, wait, took, translate, rotate } of flights) {
            const [along, down] = translate.split(' ').map((rem) => Number.parseFloat(rem));
            expect(Math.abs(along!)).toBeGreaterThanOrEqual(far[0]);
            expect(Math.abs(along!)).toBeLessThanOrEqual(far[1]);
            expect(down).toBeGreaterThanOrEqual(2);
            expect(down).toBeLessThanOrEqual(6);
            // The slant matches the flight
            expect(Math.abs(rotate)).toBeCloseTo((Math.atan2(down!, Math.abs(along!)) * 180) / Math.PI, 1);
            const [least, most] = left ? [1 - start[1], 1 - start[0]] : start;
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
});

describe('a shooting star', () => {
    it('flies as it always did at the middle of each range on a wide screen: down to the right, 14 rem by 4, in 0.8 seconds', () => {
        expect(meteorFlight(() => 0.5, 'wide')).toMatchObject({
            translate: '14.00rem 4.00rem',
            took: 0.8,
            text: '----*',
            left: false
        });
    });

    it('fades still in a phone sky, its whole flight from the side it leaves short of the far edge', () => {
        for (let seed = 0; seed < 200; seed++) {
            const { left, across, translate } = meteorFlight(seeded(seed), 'phone');
            const from = left ? 1 - across : across;
            const along = Math.abs(Number.parseFloat(translate));
            expect(from * PHONE_SKY + along).toBeLessThan(PHONE_SKY);
        }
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

describe('the moon’s dark side', () => {
    it('is off to the left as it waxes and to the right as it wanes, clear of a full moon, over a new one', () => {
        expect(moonShade({ moon: 0.25, southern: false })).toBe(-1);
        expect(moonShade({ moon: 0.75, southern: false })).toBe(1);
        // A disc's width, two radii: clear of it
        expect(Math.abs(moonShade({ moon: 0.5, southern: false }))).toBe(2);
        expect(moonShade({ moon: 0, southern: false })).toBeCloseTo(0, 9);
    });

    it('is on the other side seen from the southern half', () => {
        for (const moon of [0.1, 0.3, 0.6, 0.9])
            expect(moonShade({ moon, southern: true })).toBe(-moonShade({ moon, southern: false }));
    });
});
