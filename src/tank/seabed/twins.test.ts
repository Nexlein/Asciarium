import { describe, expect, it } from 'vitest';
import { seeded } from '../world/chance.ts';
import { art } from './grid.ts';
import { countOf, mixedWith, withMotifs } from './twins.ts';

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const DOT = ['o'];

describe('the seabed’s twins', () => {
    it('draws a mixed piece’s cells of one class as motifs where its parts say, the others as they were', () => {
        const sprite = art('*|*\n|*|', (ch) => (ch === '*' ? 'bloom tint' : 'stem'));
        expect(countOf(sprite, 'bloom')).toBe(3);
        const mixed = withMotifs(sprite, 'bloom', DOT, [true, false, true]);
        expect(mixed[0]![0]!.motif).toEqual(DOT);
        expect(mixed[0]![2]!.motif).toBeUndefined();
        expect(mixed[1]![1]!.motif).toEqual(DOT);
        // The characters and their classes stay: a motif takes its character's place and colour
        expect(mixed.map((line) => line.map(({ ch, cls }) => ch + cls))).toEqual(
            sprite.map((line) => line.map(({ ch, cls }) => ch + cls))
        );
        for (const seed of SEEDS)
            expect(
                mixedWith(sprite, 'bloom', DOT, seeded(seed))
                    .flat()
                    .some(({ motif }) => motif)
            ).toBe(true);
    });
});
