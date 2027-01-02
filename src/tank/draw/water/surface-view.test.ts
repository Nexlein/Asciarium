// The weather at the surface in characters (src/tank/draw/water/surface-view.ts). In the page:
// e2e/tank-weather.spec.ts.
import { describe, expect, it } from 'vitest';
import { seeded } from '../../world/chance.ts';
import { GLYPHS } from '../../world/glyphs.ts';
import { floeText, ringText } from './surface-view.ts';

const SEEDS = Array.from({ length: 60 }, (_, at) => at + 1);

describe('a ring in characters', () => {
    it('is as wide as told, three columns at least, now and then with the drop in its middle', () => {
        const texts = SEEDS.flatMap((seed) =>
            [1, 3, 4, 6].map((columns) => [columns, ringText(seeded(seed), columns)])
        );
        for (const [columns, text] of texts as [number, string][]) {
            expect(text).toHaveLength(Math.max(columns, 3));
            expect(text).toMatch(/^\( *\S? *\)$/);
        }
        const withDrop = texts.filter(([, text]) => /\S/.test(String(text).slice(1, -1))).length / texts.length;
        expect(withDrop).toBeGreaterThan(0.15);
        expect(withDrop).toBeLessThan(0.45);
    });
});

describe('a floe in characters', () => {
    it('is as wide as told, its foot further in at both sides, no two alike', () => {
        const drawn = SEEDS.map((seed) => {
            const columns = 8 + (seed % 12);
            const [top, foot] = floeText(seeded(seed), columns).split('\n') as [string, string];
            expect(top).toHaveLength(columns);
            // Not in brackets, as the page's buttons are
            expect(top).toMatch(/^\/.+\\$/);
            for (const character of top.slice(1, -1)) expect(GLYPHS.ice).toContain(character);
            expect(foot).toMatch(/^ {1,2}\\[-._]+\/$/);
            expect(foot.length).toBeLessThan(columns);
            expect(foot.length).toBeGreaterThanOrEqual(columns - 2);
            return `${top}${foot}`;
        });
        expect(new Set(drawn).size).toBe(drawn.length);
    });
});
