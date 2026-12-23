import { describe, expect, it } from 'vitest';
import { seeded } from './chance.ts';
import { ASCII_ONLY, mixOf, pixelParts, styleOf, styler } from './mix.ts';
import type { Style } from './mix.ts';

const SEEDS = Array.from({ length: 400 }, (_, i) => i + 1);

/** How often each style comes, over many draws, for a thing that may take these styles. */
function shares(mix: { pixel: number; mixed: number }, styles: readonly Style[]): Record<Style, number> {
    const random = seeded(7);
    const count: Record<Style, number> = { ascii: 0, pixel: 0, mixed: 0 };
    for (let i = 0; i < 20_000; i++) count[styleOf(mix, random, styles)]++;
    return { ascii: count.ascii / 20_000, pixel: count.pixel / 20_000, mixed: count.mixed / 20_000 };
}

describe('the visit’s mix', () => {
    it('leans one way or the other from visit to visit, around even, and holds for a seed', () => {
        const mixes = SEEDS.map(mixOf);
        for (const { pixel, mixed } of mixes) {
            expect(pixel).toBeGreaterThanOrEqual(0.3);
            expect(pixel).toBeLessThanOrEqual(0.7);
            expect(mixed).toBeGreaterThanOrEqual(0.1);
            expect(mixed).toBeLessThanOrEqual(0.35);
        }
        expect(mixes.some(({ pixel }) => pixel < 0.4)).toBe(true);
        expect(mixes.some(({ pixel }) => pixel > 0.6)).toBe(true);
        expect(mixOf(9)).toEqual(mixOf(9));
    });

    it('draws only the styles a thing may take, ASCII always among them', () => {
        const all = { pixel: 0.9, mixed: 0.9 };
        expect(shares(all, ['ascii']).ascii).toBe(1);
        expect(shares(all, ['ascii', 'pixel']).mixed).toBe(0);
        expect(shares(all, ['ascii', 'mixed']).pixel).toBe(0);
        expect(shares(ASCII_ONLY, ['ascii', 'pixel', 'mixed']).ascii).toBe(1);
    });

    it('draws pixels by the share of pixels, and mixed things by the share of mixed ones', () => {
        const mix = { pixel: 0.5, mixed: 0.2 };
        const twin = shares(mix, ['ascii', 'pixel']);
        expect(twin.pixel).toBeCloseTo(0.5, 1);
        const three = shares(mix, ['ascii', 'pixel', 'mixed']);
        expect(three.mixed).toBeCloseTo(0.2, 1);
        // What is not mixed comes in pixels by the share of pixels
        expect(three.pixel).toBeCloseTo(0.8 * 0.5, 1);
        // A thing with no pixel twin comes mixed as often as another comes in pixels
        expect(shares(mix, ['ascii', 'mixed']).mixed).toBeCloseTo(0.5, 1);
    });

    it('draws in characters once a floor holds the most it may otherwise, room given back counting again', () => {
        const styles = styler({ pixel: 1, mixed: 1 }, seeded(3), 4);
        const drawn = Array.from({ length: 10 }, () => styles.style(['ascii', 'pixel', 'mixed']));
        expect(drawn.slice(0, 4).every((one) => one !== 'ascii')).toBe(true);
        expect(drawn.slice(4)).toEqual(Array.from({ length: 6 }, () => 'ascii'));
        expect(styles.spent()).toBe(4);
        // A thing drawn but never laid gives its room back
        styles.refund(1);
        expect(styles.style(['ascii', 'pixel'])).toBe('pixel');
        expect(styles.style(['ascii', 'pixel'])).toBe('ascii');
        // What comes in characters anyway takes none of the room
        const quiet = styler({ pixel: 1, mixed: 1 }, seeded(3), 1);
        expect(quiet.style(['ascii'])).toBe('ascii');
        expect(quiet.spent()).toBe(0);
        expect(quiet.style(['ascii', 'pixel'])).toBe('pixel');
    });

    it('puts some of a mixed thing’s parts in pixels, one at least, the share its own', () => {
        const drawn = SEEDS.map((seed) => pixelParts(seeded(seed), 8));
        for (const parts of drawn) {
            expect(parts).toHaveLength(8);
            expect(parts).toContain(true);
        }
        const counts = new Set(drawn.map((parts) => parts.filter(Boolean).length));
        expect(counts.size).toBeGreaterThanOrEqual(5);
        expect(counts.has(8)).toBe(true);
        expect(pixelParts(seeded(1), 0)).toEqual([]);
    });
});
