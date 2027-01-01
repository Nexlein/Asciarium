import { describe, expect, it } from 'vitest';
import { fishSegments } from '../../../shared/fish.ts';
import { OWNERS, numbered } from '../../../tests/fixtures.ts';
import { seeded } from '../world/chance.ts';
import { numberText } from '../words.ts';
import { fishText } from './fish-text.ts';

const BULLE = { ...numbered(43), name: 'Bulle' };
const LINK = 'https://asciarium.nexlein.dev/fish/43';
/** Its line, facing each way. */
const [RIGHT, LEFT] = (['right', 'left'] as const).map((facing) =>
    fishSegments(BULLE, facing)
        .map(({ text }) => text)
        .join('')
) as [string, string];
const texts = Array.from({ length: 200 }, (_, seed) => fishText(BULLE, LINK, seeded(seed), 'en'));

describe('a fish as text', () => {
    it('is its line, its name and its link, a line each', () => {
        for (const text of texts) {
            const [line, ...rest] = text.split('\n');
            expect([line!.startsWith(RIGHT), line!.endsWith(LEFT)]).toContain(true);
            expect(rest).toEqual(['Bulle #43', LINK]);
        }
        expect(fishText(BULLE, LINK, seeded(1), 'fr')).toContain(`\nBulle ${numberText(43, 'fr')}\n`);
    });

    it("shows the owner's fish as its card does, its bones in characters", () => {
        for (let seed = 0; seed < 20; seed++)
            expect(fishText(OWNERS, LINK, seeded(seed), 'en')).toMatch(/^><─{4}\(°> | <°\)─{4}><\n/);
    });

    it('has two to five bubbles from its mouth, each time its own', () => {
        const lines = texts.map((text) => text.split('\n')[0]!);
        const right = lines.filter((line) => line.startsWith(RIGHT));
        const left = lines.filter((line) => line.endsWith(LEFT));
        for (const line of right) expect(line.slice(RIGHT.length)).toMatch(/^( {1,3}[.·°ºo]){2,5}$/);
        for (const line of left) expect(line.slice(0, -LEFT.length)).toMatch(/^([.·°ºo] {1,3}){2,5}$/);
        expect(new Set(lines).size).toBeGreaterThan(190);
        // As often one way as the other
        expect(Math.min(right.length, left.length)).toBeGreaterThan(70);
    });
});
