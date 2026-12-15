import { describe, expect, it } from 'vitest';
import { EYES, SIZES, TAILS } from '../../../shared/fish.ts';
import { NAME_MAX } from '../../../shared/name.ts';
import { seeded } from '../world/chance.ts';
import { GLYPHS } from '../world/glyphs.ts';
import { bubbles, fileName, LAYOUT, POSTCARD } from './postcard.ts';

/** The length of the longest part in this list. */
const longest = (list: readonly string[]) => Math.max(...list.map((part) => part.length));

describe("a fish's picture", () => {
    const seeds = Array.from({ length: 200 }, (_, seed) => seed);
    // A character of the mono font is 0.6 em wide. The longest fish, a tail, its body repeated, an eye and a mouth, and
    // the longest name with a number up to 9999, centred: the bubbles keep out of the widest
    const ADVANCE = 0.6;
    const fish = (longest(TAILS) + Math.max(...SIZES) + longest(EYES) + 1) * LAYOUT.fish.size * ADVANCE;
    const name = (NAME_MAX + ' n° 9999'.length) * LAYOUT.name.size * ADVANCE;
    const widest = Math.max(fish, name);
    const clear = { left: (POSTCARD.width - widest) / 2, right: (POSTCARD.width + widest) / 2 };

    it('draws its bubbles inside the picture, either side of the fish and its words', () => {
        for (const seed of seeds)
            for (const { x, y, size } of bubbles(seeded(seed))) {
                // The bubble's middle at x
                const half = (size * ADVANCE) / 2;
                expect(x + half < clear.left || x - half > clear.right).toBe(true);
                expect(x + half).toBeLessThan(POSTCARD.width);
                expect(y - size).toBeGreaterThan(0);
                expect(y).toBeLessThan(POSTCARD.height - LAYOUT.site.inset - LAYOUT.site.size);
            }
    });

    it('draws trails of bubbles that rise and grow, on both sides', () => {
        for (const seed of seeds) {
            const drawn = bubbles(seeded(seed));
            expect(drawn.some(({ x }) => x < clear.left)).toBe(true);
            expect(drawn.some(({ x }) => x > clear.right)).toBe(true);
            expect(drawn.length).toBeGreaterThanOrEqual(6);
        }
        const [first, second] = bubbles(seeded(1));
        expect(second!.y).toBeLessThan(first!.y);
        expect(second!.size).toBeGreaterThan(first!.size);
        // Round characters, growing as the bubble does, never as big as a letter
        const round = Array.from(GLYPHS.round);
        expect(round.indexOf(second!.glyph)).toBeGreaterThanOrEqual(round.indexOf(first!.glyph));
        for (const seed of seeds)
            for (const { glyph } of bubbles(seeded(seed))) expect(['°', 'º', 'o']).toContain(glyph);
    });

    it('differs from one download to the next', () => {
        expect(bubbles(seeded(1))).not.toEqual(bubbles(seeded(2)));
    });

    it('is named after the fish, in ASCII', () => {
        expect(fileName('Nemo', 12)).toBe('asciarium-nemo-12.png');
        expect(fileName("Éloïse d'Arc", 3)).toBe('asciarium-eloise-d-arc-3.png');
        expect(fileName('Œdipe_Ærø', 7)).toBe('asciarium-oedipe-aero-7.png');
        expect(fileName('-- Bob --', 40)).toBe('asciarium-bob-40.png');
    });
});
