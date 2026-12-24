import { describe, expect, it } from 'vitest';
import { NAME_MAX } from '../../../shared/name.ts';
import { OWNERS } from '../../../tests/fixtures.ts';
import { lengthOf } from '../draw/line.ts';
import { seeded } from '../world/chance.ts';
import { GLYPHS } from '../world/glyphs.ts';
import { ASCII_ONLY, mixOf } from '../world/mix.ts';
import { bubbles, fileName, LAYOUT, POSTCARD } from './postcard.ts';

describe("a fish's picture", () => {
    const seeds = Array.from({ length: 200 }, (_, seed) => seed);
    const MIX = mixOf(1);
    // A character of the mono font is 0.6 em wide. The longest fish, the owner's (shared/fish.ts has none longer than
    // eight), and the longest name with a number up to 9999, centred: the bubbles keep out of the widest
    const ADVANCE = 0.6;
    const fish = lengthOf(OWNERS) * LAYOUT.fish.size * ADVANCE;
    const name = (NAME_MAX + ' n° 9999'.length) * LAYOUT.name.size * ADVANCE;
    const widest = Math.max(fish, name);
    const clear = { left: (POSTCARD.width - widest) / 2, right: (POSTCARD.width + widest) / 2 };

    it('draws its bubbles inside the picture, either side of the fish and its words', () => {
        for (const seed of seeds)
            for (const { x, y, size } of bubbles(seeded(seed), MIX)) {
                // The bubble's middle at x; drawn, in pixels the widest, it may be wider than its character
                const half = 0.4 * size;
                expect(x + half < clear.left || x - half > clear.right).toBe(true);
                expect(x + half).toBeLessThan(POSTCARD.width);
                expect(y - size).toBeGreaterThan(0);
                expect(y).toBeLessThan(POSTCARD.height - LAYOUT.site.inset - LAYOUT.site.size);
            }
    });

    it('draws trails of bubbles that rise and grow, on both sides', () => {
        for (const seed of seeds) {
            const drawn = bubbles(seeded(seed), MIX);
            expect(drawn.some(({ x }) => x < clear.left)).toBe(true);
            expect(drawn.some(({ x }) => x > clear.right)).toBe(true);
            expect(drawn.length).toBeGreaterThanOrEqual(6);
        }
        const [first, second] = bubbles(seeded(1), MIX);
        expect(second!.y).toBeLessThan(first!.y);
        expect(second!.size).toBeGreaterThan(first!.size);
        // Round characters, growing as the bubble does, never as big as a letter
        const round = Array.from(GLYPHS.round);
        expect(round.indexOf(second!.glyph)).toBeGreaterThanOrEqual(round.indexOf(first!.glyph));
        for (const seed of seeds)
            for (const { glyph } of bubbles(seeded(seed), MIX)) expect(['°', 'º', 'o']).toContain(glyph);
    });

    it('draws its bubbles in characters, in pixels and in low poly, as this mix has them', () => {
        const drawn = seeds.flatMap((seed) => bubbles(seeded(seed), MIX));
        for (const style of ['ascii', 'pixel', 'facets'])
            expect(drawn.filter((bubble) => bubble.style === style).length / drawn.length, style).toBeGreaterThan(0.15);
        expect(bubbles(seeded(1), ASCII_ONLY).every(({ style }) => style === 'ascii')).toBe(true);
    });

    it('differs from one download to the next', () => {
        expect(bubbles(seeded(1), MIX)).not.toEqual(bubbles(seeded(2), MIX));
    });

    it('is named after the fish, in ASCII', () => {
        expect(fileName('Nemo', 12)).toBe('asciarium-nemo-12.png');
        expect(fileName("Éloïse d'Arc", 3)).toBe('asciarium-eloise-d-arc-3.png');
        expect(fileName('Œdipe_Ærø', 7)).toBe('asciarium-oedipe-aero-7.png');
        expect(fileName('-- Bob --', 40)).toBe('asciarium-bob-40.png');
    });
});
