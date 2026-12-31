// When the water clouds (murk-view.ts): its puffs counted, not drawn; ink-and-dye.test.ts in passers/ looks at one.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seeded } from '../world/chance.ts';
import { mixOf } from '../world/mix.ts';
import { createWorld } from '../world/sim.ts';
import type { Crumb } from '../world/sim.ts';
import { createMurk } from './murk-view.ts';

const kind = vi.hoisted(() => ({ device: 'wide' as 'wide' | 'phone' }));
vi.mock('../screen.ts', () => ({ device: () => kind.device }));
const puffs = vi.hoisted((): { x: number; y: number }[] => []);
vi.mock('../passers/clouds.ts', () => ({
    createClouds: () => ({
        leave: (_: unknown, x: number, y: number) => puffs.push({ x, y }),
        count: () => puffs.length,
        frame: () => undefined,
        clear: () => undefined
    })
}));

const SEEDS = Array.from({ length: 30 }, (_, seed) => seed + 1);
const world = createWorld(1, { left: 0, right: 1000, top: 0, bottom: 600, surface: 26 });
const crumbs = (count: number) => Array.from({ length: count }, (_, at) => ({ x: 100 * at, y: 500 }) as Crumb);

/** The puffs that rise in a minute over so many crumbs, the oldest gone after so many seconds. */
function rise(seed: number, count: number) {
    puffs.length = 0;
    vi.mocked(Math.random).mockImplementation(seeded(seed));
    const murk = createMurk({} as HTMLElement, mixOf(seed));
    const lying = crumbs(count);
    for (let time = 0; time < 60; time += 0.1) murk.frame(0.1, world, lying);
    return [...puffs];
}

describe('the murk', () => {
    beforeEach(() => void vi.spyOn(Math, 'random'));
    afterEach(() => void vi.restoreAllMocks());

    it('rises over too many crumbs, not over a few', () => {
        for (const seed of SEEDS) {
            expect(rise(seed, 3)).toEqual([]);
            expect(rise(seed, 8).length).toBeGreaterThan(0);
        }
    });

    it.each([
        { device: 'wide' as const, most: 6 },
        { device: 'phone' as const, most: 3 }
    ])('hangs in $most puffs at most, $device, each over one of the crumbs', ({ device, most }) => {
        kind.device = device;
        for (const seed of SEEDS) {
            const hanging = rise(seed, 9);
            expect(hanging).toHaveLength(most);
            for (const { x, y } of hanging) {
                expect(x % 100).toBe(0);
                expect(y).toBeLessThan(500);
            }
        }
    });
});
