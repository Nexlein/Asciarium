import { describe, expect, it } from 'vitest';
import { seeded } from './chance.ts';
import { ASCII_ONLY, mixOf, pixelParts, styleOf, styler } from './mix.ts';
import type { Mix, Style } from './mix.ts';

const SEEDS = Array.from({ length: 400 }, (_, i) => i + 1);

/** How often each style comes, over many draws, for a thing that may take these styles. */
function shares(mix: Mix, styles: readonly Style[]): Record<Style, number> {
    const random = seeded(7);
    const share: Record<Style, number> = { ascii: 0, pixel: 0, facets: 0, mixed: 0 };
    for (let i = 0; i < 20_000; i++) share[styleOf(mix, random, styles)] += 1 / 20_000;
    return share;
}

describe('the visit’s mix', () => {
    it('leans one way or the other from visit to visit, around even, and holds for a seed', () => {
        const mixes = SEEDS.map(mixOf);
        for (const { mixed } of mixes) {
            expect(mixed).toBeGreaterThanOrEqual(0.1);
            expect(mixed).toBeLessThanOrEqual(0.35);
        }
        // Each of the three: a third of what may come in all, never rare, never nearly all, now less, now more
        for (const style of ['ascii', 'pixel', 'facets'] as const) {
            const drawn = mixes.map((mix) => mix[style] / (mix.ascii + mix.pixel + mix.facets));
            expect(drawn.reduce((sum, share) => sum + share, 0) / drawn.length, style).toBeCloseTo(1 / 3, 1);
            expect(Math.min(...drawn), style).toBeGreaterThan(0.14);
            expect(Math.min(...drawn), style).toBeLessThan(0.24);
            expect(Math.max(...drawn), style).toBeGreaterThan(0.45);
            expect(Math.max(...drawn), style).toBeLessThan(0.61);
        }
        expect(mixOf(9)).toEqual(mixOf(9));
    });

    it('draws only the styles a thing may take', () => {
        const all = { ascii: 0.1, pixel: 0.9, facets: 0.9, mixed: 0.9 };
        const lists: Style[][] = [
            ['ascii'],
            ['ascii', 'pixel'],
            ['pixel', 'facets'],
            ['ascii', 'mixed', 'facets'],
            ['ascii', 'pixel', 'mixed', 'facets']
        ];
        for (const styles of lists)
            for (const [style, share] of Object.entries(shares(all, styles)))
                expect(share > 0, `${style} among ${styles.join(', ')}`).toBe(styles.some((each) => each === style));
        expect(shares(ASCII_ONLY, ['ascii', 'pixel', 'facets', 'mixed']).ascii).toBeCloseTo(1);
    });

    it('draws each style as readily as the mix has it, and mixed things by the share of mixed ones', () => {
        const mix = { ascii: 1, pixel: 1, facets: 2, mixed: 0.2 };
        const twin = shares(mix, ['ascii', 'pixel']);
        expect(twin.pixel).toBeCloseTo(0.5, 1);
        const three = shares(mix, ['ascii', 'pixel', 'mixed']);
        expect(three.mixed).toBeCloseTo(0.2, 1);
        // What is not mixed comes in pixels as readily as in characters
        expect(three.pixel).toBeCloseTo(0.8 * 0.5, 1);
        // Low poly beside the others, twice as readily
        expect(shares(mix, ['pixel', 'facets']).facets).toBeCloseTo(2 / 3, 1);
        expect(shares(mix, ['ascii', 'pixel', 'mixed', 'facets']).facets).toBeCloseTo(0.8 * 0.5, 1);
        // A thing with no pixel twin comes mixed as often as another comes in pixels
        expect(shares(mix, ['ascii', 'mixed']).mixed).toBeCloseTo(0.5, 1);
        expect(shares(mix, ['ascii', 'mixed', 'facets']).mixed).toBeCloseTo(0.25, 1);
    });

    it('draws in characters once a floor holds the most it may otherwise, room given back counting again', () => {
        const all = { ascii: 0, pixel: 1, facets: 1, mixed: 0.5 };
        const styles = styler(all, seeded(3), 4);
        const drawn = Array.from({ length: 10 }, () => styles.style(['ascii', 'pixel', 'mixed', 'facets']));
        expect(drawn.slice(0, 4).every((one) => one !== 'ascii')).toBe(true);
        expect(drawn.slice(4)).toEqual(Array.from({ length: 6 }, () => 'ascii'));
        expect(styles.spent()).toBe(4);
        // A thing drawn but never laid gives its room back
        styles.refund(1);
        expect(styles.style(['ascii', 'pixel'])).toBe('pixel');
        expect(styles.style(['ascii', 'pixel'])).toBe('ascii');
        // What comes in characters anyway takes none of the room, nor what never does, whose styles no room holds back
        const quiet = styler(all, seeded(3), 1);
        expect(quiet.style(['ascii'])).toBe('ascii');
        const creatures = Array.from({ length: 20 }, () => quiet.style(['pixel', 'facets']));
        expect(new Set(creatures)).toEqual(new Set(['pixel', 'facets']));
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
