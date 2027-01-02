// The visitor's fish let go from the maker: the way drawn, and how it goes (src/tank/world/ways/launch.ts). Swum in the
// world: src/tank/world/sim/entering.test.ts; drawn in the page: e2e/tank-maker.spec.ts.
import { describe, expect, it } from 'vitest';
import { seeded } from '../chance.ts';
import type { Range } from '../chance.ts';
import { LAUNCH, diveAt, endSpeed, planLaunch, swimFrames, swimPath } from './launch.ts';
import type { Flight, LaunchPlan } from './launch.ts';

/** The numbers a plan was drawn with, by name: its way, side and facing aside. */
function numbers(plan: LaunchPlan): [string, number][] {
    return Object.entries(plan).filter((entry): entry is [string, number] => typeof entry[1] === 'number');
}

/** The range each number of a way is drawn from. */
const RANGES: Record<LaunchPlan['way'], Record<string, Range>> = {
    in: { height: LAUNCH.height, after: LAUNCH.in.after },
    swim: LAUNCH.swim,
    dive: { ...LAUNCH.dive, height: LAUNCH.height }
};

describe('planLaunch', () => {
    it('draws each way about as often, and either side or facing', () => {
        const random = seeded(7);
        const plans = Array.from({ length: 3000 }, () => planLaunch(random));
        for (const way of ['in', 'swim', 'dive']) {
            const share = plans.filter((plan) => plan.way === way).length / plans.length;
            expect(share).toBeGreaterThan(0.3);
            expect(share).toBeLessThan(0.37);
        }
        const sides = new Set(plans.flatMap((plan) => (plan.way === 'in' ? [plan.side] : [])));
        const facings = new Set(plans.flatMap((plan) => (plan.way === 'dive' ? [plan.facing] : [])));
        expect([...sides].toSorted()).toEqual(['left', 'right']);
        expect([...facings].toSorted()).toEqual(['left', 'right']);
    });

    it('draws every number within its range, the bubbles whole, and no two plans alike', () => {
        const random = seeded(11);
        const plans = Array.from({ length: 600 }, () => planLaunch(random));
        for (const plan of plans)
            for (const [name, value] of numbers(plan)) {
                const [low, high] = RANGES[plan.way][name]!;
                expect(value).toBeGreaterThanOrEqual(low);
                expect(value).toBeLessThanOrEqual(high);
            }
        for (const plan of plans) if (plan.way === 'dive') expect(Number.isInteger(plan.bubbles)).toBe(true);
        expect(new Set(plans.map((plan) => JSON.stringify(plan))).size).toBe(plans.length);
    });

    it('draws a whole plan from the ends of the range of chance', () => {
        expect(planLaunch(() => 0)).toEqual({ way: 'in', side: 'left', height: 0.12, after: 0.3 });
        expect(planLaunch(() => 0.5).way).toBe('swim');
        expect(planLaunch(() => 0.999_999)).toMatchObject({ way: 'dive', facing: 'left', bubbles: 6 });
    });
});

/** A swim off of 60 pixels along and 30 down in 3 seconds, to half the preview's size, tilting 0.2 degrees per pixel a
 * second, 10 at most. */
const FLIGHT: Flight = { along: 60, drop: 30, scale: 0.5, took: 3, tilt: { gain: 0.2, most: 10 } };

describe('swimPath', () => {
    it('starts at the preview, as big and level, and ends where the fish takes over, at its size and level', () => {
        expect(swimPath(FLIGHT, 0)).toEqual({ x: 0, y: 0, scale: 1, pitch: expect.closeTo(0, 9) });
        expect(swimPath(FLIGHT, 1)).toEqual({ x: 60, y: 30, scale: 0.5, pitch: expect.closeTo(0, 9) });
        expect(swimPath(FLIGHT, -1)).toEqual(swimPath(FLIGHT, 0));
        expect(swimPath(FLIGHT, 2)).toEqual(swimPath(FLIGHT, 1));
    });

    it('speeds up evenly from rest, to swim on as the fish does at the end: twice as fast as on average', () => {
        // By hand: a quarter of the way at half the time, and 2 × 60 / 3 pixels a second at the end
        expect(swimPath(FLIGHT, 0.5).x).toBe(15);
        expect(endSpeed(FLIGHT)).toBe(40);
        const last = (swimPath(FLIGHT, 1).x - swimPath(FLIGHT, 0.999).x) / (0.001 * FLIGHT.took);
        expect(last).toBeCloseTo(40, 1);
    });

    it('sinks from rest, settling at its height, and shrinks most at first, as a fish swimming away', () => {
        expect(swimPath(FLIGHT, 0.5).y).toBe(15);
        // By hand: the size at a tenth, 1 - 0.5 × (1 - 0.9²)
        expect(swimPath(FLIGHT, 0.1).scale).toBeCloseTo(0.905, 9);
        expect(swimPath(FLIGHT, 0.5).scale).toBe(0.625);
    });

    it('tilts its nose down as it sinks, most halfway, as far as its tilt allows, up as it rises', () => {
        // By hand: sinking 30 × 6 × ¼ / 3 = 15 pixels a second halfway, 3 degrees at 0.2 a pixel
        expect(swimPath(FLIGHT, 0.5).pitch).toBeCloseTo(-3, 9);
        expect(swimPath({ ...FLIGHT, drop: 300 }, 0.5).pitch).toBe(-10);
        expect(swimPath({ ...FLIGHT, drop: -30 }, 0.5).pitch).toBeCloseTo(3, 9);
    });
});

describe('swimFrames', () => {
    it('samples the swim off thirty times a second, turned the way the fish faces, then coasts on as it fades', () => {
        const { swim, coast } = swimFrames(FLIGHT, 'right');
        expect(swim).toHaveLength(91);
        expect(swim[0]).toEqual({ transform: 'translate(0.0px, 0.0px) rotate(0.00deg) scale(1.0000)' });
        // Facing right, nose down turns it clockwise
        expect(swim[45]).toEqual({ transform: 'translate(15.0px, 15.0px) rotate(3.00deg) scale(0.6250)' });
        expect(swim.at(-1)).toEqual({ transform: 'translate(60.0px, 30.0px) rotate(0.00deg) scale(0.5000)' });
        // On at 40 pixels a second for the coast
        expect(coast).toEqual([
            { transform: 'translate(60.0px, 30.0px) rotate(0.00deg) scale(0.5000)', opacity: 1 },
            {
                transform: `translate(${(60 + 40 * LAUNCH.coast).toFixed(1)}px, 30.0px) rotate(0.00deg) scale(0.5000)`,
                opacity: 0
            }
        ]);
    });

    it('facing left, goes left, nose down turning it the other way', () => {
        const { swim } = swimFrames(FLIGHT, 'left');
        expect(swim[45]).toEqual({ transform: 'translate(-15.0px, 15.0px) rotate(-3.00deg) scale(0.6250)' });
    });
});

describe('diveAt', () => {
    it('falls fast as it goes in, its nose down, and levels out as it comes to its height', () => {
        expect(diveAt(0)).toEqual({ drop: 1, nose: 1 });
        expect(diveAt(1)).toEqual({ drop: 0, nose: 0 });
        // Half its fall by under a third of the dive: by hand, at 1 - √½
        expect(diveAt(1 - Math.SQRT1_2).drop).toBeCloseTo(0.5, 9);
        expect(diveAt(0.5)).toEqual({ drop: 0.25, nose: 0.5 });
        expect(diveAt(3)).toEqual(diveAt(1));
    });
});
