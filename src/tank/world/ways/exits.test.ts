// The way a fish swapped out leaves the tank, drawn (src/tank/world/ways/exits.ts). Swum in the world:
// src/tank/world/sim/leaving.test.ts; set off by the school: src/tank/world/school/school.test.ts.
import { describe, expect, it } from 'vitest';
import { seeded } from '../chance.ts';
import { EXIT, planExit } from './exits.ts';
import type { Exit } from '../sim.ts';

/** How often each way comes in `count` plans for a fish `sideTime` seconds from out past a wall. */
function shares(sideTime: number, count = 4000): Record<string, number> {
    const random = seeded(5);
    const ways: Record<string, number> = {};
    for (let i = 0; i < count; i++) {
        const { way } = planExit(random, sideTime, 40);
        ways[way] = (ways[way] ?? 0) + 1 / count;
    }
    return ways;
}

describe('planExit', () => {
    it('draws past a wall half the time, up or down a fifth each, a fade a tenth', () => {
        const ways = shares(EXIT.side);
        const expected = { side: 0.5, up: 0.2, down: 0.2, fade: 0.1 };
        for (const [way, share] of Object.entries(expected)) expect(Math.abs(ways[way]! - share)).toBeLessThan(0.03);
    });

    it('never draws past a wall for a fish too far from one: up or down two fifths each, a fade a fifth', () => {
        const ways = shares(EXIT.side + 0.01);
        const expected = { up: 0.4, down: 0.4, fade: 0.2 };
        expect(ways['side']).toBeUndefined();
        for (const [way, share] of Object.entries(expected)) expect(Math.abs(ways[way]! - share)).toBeLessThan(0.03);
    });

    it('goes past the wall as far as asked, and up or down in a time and a nose drawn in their ranges', () => {
        const random = seeded(9);
        const plans: Exit[] = Array.from({ length: 400 }, () => planExit(random, 0, 40));
        for (const plan of plans) {
            if (plan.way === 'side') expect(plan.beyond).toBe(40);
            if (plan.way !== 'up' && plan.way !== 'down') continue;
            expect(plan.took).toBeGreaterThanOrEqual(EXIT.took[0]);
            expect(plan.took).toBeLessThanOrEqual(EXIT.took[1]);
            expect(plan.nose).toBeGreaterThanOrEqual(EXIT.nose[0]);
            expect(plan.nose).toBeLessThanOrEqual(EXIT.nose[1]);
        }
        const tooks = new Set(plans.flatMap((plan) => ('took' in plan ? [plan.took] : [])));
        expect(tooks.size).toBeGreaterThan(100);
    });
});
