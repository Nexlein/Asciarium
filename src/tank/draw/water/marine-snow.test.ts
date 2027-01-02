// The marine snow's fall (marine-snow.ts). The browser tests (e2e/tank-decor.spec.ts) have it fall in the page.
import { describe, expect, it } from 'vitest';
import { fallOf } from './marine-snow.ts';
import { seeded } from '../../world/chance.ts';

describe('the marine snow', () => {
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
