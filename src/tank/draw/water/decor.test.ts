// The decor's surface (decor.ts): one length of its wave, drawn each visit, and its pieces' motion. The browser tests
// (e2e/tank-decor.spec.ts) draw the rest of the decor in the page.
import { describe, expect, it } from 'vitest';
import { DRAWN, fallOf, swayOf, wave } from './decor.ts';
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

    it('lets each speck of snow fall at its own speed, the near ones faster, drifting a little', () => {
        const height = 800;
        for (let seed = 0; seed < 200; seed++) {
            const near = fallOf(seeded(seed), true, height);
            const far = fallOf(seeded(seed), false, height);
            // 9 to 14 pixels a second near, 5 to 10 further, over the height and 60 more
            expect(near.duration).toBeGreaterThanOrEqual((860 / 14) * 1000 - 1);
            expect(near.duration).toBeLessThanOrEqual((860 / 9) * 1000 + 1);
            expect(far.duration).toBeGreaterThanOrEqual((860 / 10) * 1000 - 1);
            expect(far.duration).toBeLessThanOrEqual((860 / 5) * 1000 + 1);
            expect(far.duration).toBeGreaterThan(near.duration);
            expect(Math.abs(near.drift)).toBeLessThanOrEqual(20);
        }
        // Large and small, clear and faint
        const falls = Array.from({ length: 200 }, (_, seed) => fallOf(seeded(seed), false, height));
        for (const [part, least, most] of [
            ['size', 0.75, 1.3],
            ['clear', 0.55, 1]
        ] as const) {
            const values = falls.map((fall) => fall[part]);
            expect(Math.min(...values)).toBeGreaterThanOrEqual(least);
            expect(Math.max(...values)).toBeLessThanOrEqual(most);
            expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.8 * (most - least));
        }
    });
});
