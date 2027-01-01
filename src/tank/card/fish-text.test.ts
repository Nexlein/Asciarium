import { describe, expect, it } from 'vitest';
import { drawFish } from '../../../shared/fish.ts';
import { OWNERS, numbered } from '../../../tests/fixtures.ts';
import { seeded } from '../world/chance.ts';
import { numberText } from '../words.ts';
import { fishText } from './fish-text.ts';

const BULLE = { ...numbered(43), name: 'Bulle' };
const LINK = 'https://asciarium.nexlein.dev/fish/43';
const texts = Array.from({ length: 200 }, (_, seed) => fishText(BULLE, LINK, seeded(seed), 'en'));

describe('a fish as text', () => {
    it('is its line, its name and its link, a line each', () => {
        for (const text of texts) {
            const [line, ...rest] = text.split('\n');
            expect(line!.startsWith(drawFish(BULLE))).toBe(true);
            expect(rest).toEqual(['Bulle #43', LINK]);
        }
        expect(fishText(BULLE, LINK, seeded(1), 'fr')).toContain(`\nBulle ${numberText(43, 'fr')}\n`);
    });

    it("shows the owner's fish as its card does, its bones in characters", () => {
        expect(fishText(OWNERS, LINK, seeded(1), 'en')).toMatch(/^><─{4}\(°> /);
    });

    it('has two to five bubbles from its mouth, each time its own', () => {
        const trails = texts.map((text) => text.split('\n')[0]!.slice(drawFish(BULLE).length));
        for (const trail of trails) expect(trail).toMatch(/^( {1,3}[.·°ºo]){2,5}$/);
        expect(new Set(trails).size).toBeGreaterThan(190);
    });
});
