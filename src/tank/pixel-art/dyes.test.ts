import { describe, expect, it } from 'vitest';
import { seeded } from '../world/chance.ts';
import { colour } from './dyes.ts';
import type { Dyed } from './dyes.ts';

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

/** A colour's lightness, chroma and hue. */
const parts = (css: string) =>
    css
        .match(/^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/)!
        .slice(1)
        .map(Number);

describe('colour', () => {
    const dyed: Dyed = {
        dyes: [{ hues: [[350, 370]], tones: { a: { l: 0.5, c: 0.1 }, b: { l: 0.8, c: 0.05, turn: 30 } } }],
        fixed: { w: '#ffffff' }
    };
    it('draws each dye in a hue of its own ranges, wrapping past 360, its letters at their tones and turns', () => {
        for (const seed of SEEDS) {
            const palette = colour(dyed, seeded(seed));
            const [l, c, hue] = parts(palette.a!);
            expect(hue! >= 350 || hue! <= 10).toBe(true);
            expect(l).toBeCloseTo(0.5, 1);
            expect(c).toBeGreaterThanOrEqual(0.075);
            expect(c).toBeLessThanOrEqual(0.12);
            expect((parts(palette.b!)[2]! - hue! + 360) % 360).toBeCloseTo(30, 0);
            expect(palette.w).toBe('#ffffff');
        }
    });

    it('draws each degree of a dye’s ranges as likely, a narrow range as seldom as it is narrow', () => {
        const narrow: Dyed = {
            dyes: [
                {
                    hues: [
                        [0, 10],
                        [100, 190]
                    ],
                    tones: { a: { l: 0.5, c: 0.1 } }
                }
            ]
        };
        const draws = Array.from({ length: 2000 }, (_, i) => parts(colour(narrow, seeded(i + 1)).a!)[2]!);
        const share = draws.filter((hue) => hue <= 10).length / draws.length;
        // A tenth of the degrees: a tenth of the draws, not a half
        expect(share).toBeGreaterThan(0.06);
        expect(share).toBeLessThan(0.14);
    });
});
