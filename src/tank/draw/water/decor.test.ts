// The decor's surface (decor.ts): one length of its wave, drawn each visit, and its pieces' motion. The browser tests
// (e2e/tank-decor.spec.ts) draw the rest of the decor in the page.
import { describe, expect, it } from 'vitest';
import { DRAWN, swayOf, wave } from './decor.ts';
import { GLYPHS } from '../../world/glyphs.ts';
import { seeded } from '../../world/chance.ts';

describe('wave', () => {
    it('is one length long, in ripples and spaces, ending in a space so its lengths run on', () => {
        const waves = Array.from({ length: 40 }, (_, i) => wave(seeded(i + 1)));
        for (const drawn of waves) {
            expect(drawn).toHaveLength(DRAWN.wave.length);
            expect(drawn.at(-1)).toBe(' ');
            for (const ch of drawn) expect(`${GLYPHS.wave} `).toContain(ch);
        }
        expect(new Set(waves).size).toBe(waves.length);
    });
});

describe('the decor’s motion', () => {
    it('sways each stalk and ray its own way, within its range, from anywhere in its round trip', () => {
        const bounds = {
            kelp: { angle: [5, 10], duration: [4500, 6900] },
            ray: { angle: [3, 5], duration: [14_000, 24_000] }
        } as const;
        for (const kind of ['kelp', 'ray'] as const) {
            const drawn = Array.from({ length: 200 }, (_, seed) => swayOf(seeded(seed), kind));
            for (const { angle, duration, delay } of drawn) {
                expect(angle).toBeGreaterThanOrEqual(bounds[kind].angle[0]);
                expect(angle).toBeLessThanOrEqual(bounds[kind].angle[1]);
                expect(duration).toBeGreaterThanOrEqual(bounds[kind].duration[0]);
                expect(duration).toBeLessThanOrEqual(bounds[kind].duration[1]);
                expect(delay).toBeLessThanOrEqual(0);
                expect(delay).toBeGreaterThanOrEqual(-2 * duration);
            }
            // Past the first way too: some start on their way back
            expect(drawn.some(({ duration, delay }) => delay < -duration)).toBe(true);
            expect(new Set(drawn.map(({ duration }) => duration)).size).toBe(drawn.length);
        }
    });
});
