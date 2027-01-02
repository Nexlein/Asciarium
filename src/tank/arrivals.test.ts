// How fish come into the water (src/tank/arrivals.ts): the ways drawn, made the world's by where the words, the sky and
// the drifting planes are, on a made-up page. The browser tests (e2e/tank-maker.spec.ts, e2e/tank-descent.spec.ts) see
// them swim.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { member, numbered } from '../../tests/fixtures.ts';
import { createArrivals } from './arrivals.ts';
import { ENTRY } from './world/ways/descent.ts';
import type { CastPlan } from './world/ways/descent.ts';
import { LAUNCH } from './world/ways/launch.ts';
import type { Coming } from './world/school/comings.ts';
import { createWorld } from './world/sim.ts';
import type { World } from './world/sim.ts';
import { seeded } from './world/chance.ts';

const TANK = { left: 16, right: 1184, top: 60, bottom: 700, surface: 0 };
/** The words' place, and their pool past their foot (`bottom` of .intro::before): the open water starts at 340. */
const WORDS = { offsetTop: 100, offsetHeight: 200 } as HTMLElement;
const POOL = 340;

beforeEach(() => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    // Characters 8.4 px wide
    const measuring = { font: '', measureText: (text: string) => ({ width: text.length * 8.4 }) };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => measuring }) });
    vi.stubGlobal('getComputedStyle', () => ({ bottom: '-40px' }));
});
afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

/** What the arrivals read of the page as they start. */
interface Seen {
    plunge?: number;
    sky?: number;
    drift?: { x: number; y: number };
    cast?: CastPlan;
}

/** The arrivals over this world, the camera breaking the surface in `plunge` seconds, this share of the sky then still
 * in sight, the planes drifted so; its first fish share `cast`. */
const arrivals = (
    world: World,
    { plunge = 2, sky = 0, drift = { x: 0, y: 0 }, cast = { ways: ENTRY.ways, pace: 1 } }: Seen = {}
) =>
    createArrivals({
        world,
        words: WORDS,
        parallax: { shift: () => drift } as unknown as Parameters<typeof createArrivals>[0]['parallax'],
        descent: { plungeIn: () => plunge, sky: () => sky, cast }
    });

/** How eight fish come in, this share of the sky in sight as they fall, the draws the same whatever it is. */
const cast = (seed: number, sky: number): (Coming | undefined)[] => {
    vi.spyOn(Math, 'random').mockImplementation(seeded(seed));
    const world = createWorld(seed, TANK);
    const entrance = arrivals(world, { sky }).entrance(undefined, undefined, 8);
    return Array.from({ length: 8 }, (_, at) => entrance?.(member(numbered(at + 1)), at));
};

describe('the first cast, as the page arrives', () => {
    it('falls from the sky as high as it shows; with none left, dives from the surface, the camera under it', () => {
        let falls = 0;
        for (let seed = 0; seed < 30; seed++) {
            const [high, half, none] = [cast(seed, 1), cast(seed, 0.5), cast(seed, 0)];
            high.forEach((coming, at) => {
                const from = coming?.from;
                if (from?.way !== 'fall') return;
                falls += 1;
                expect(half[at]?.from).toEqual({ ...from, height: from.height / 2 });
                const { height, fell, way, ...rest } = from;
                expect(none[at]?.from).toEqual({ ...rest, way: 'dive' });
                // The dive shows once the camera is under, as long after as the splash is before or after that
                const apart = none[at]!.at - 2;
                expect(apart).toBeGreaterThanOrEqual(0);
                const starts = [2 + apart - fell, 2 - apart - fell].map((start) => Math.abs(start));
                expect(starts).toContainEqual(expect.closeTo(coming!.at, 9));
                expect([way, height > 0]).toEqual(['fall', true]);
            });
        }
        expect(falls).toBeGreaterThan(20);
    });

    it('falls one by one when the list comes late, never all at once for those due already', () => {
        const fall = ENTRY.ways.filter(({ way }) => way === 'fall');
        for (const sky of [0, 1])
            for (const plunge of [0, 0.4]) {
                const world = createWorld(1, TANK);
                const seen = { plunge, sky, cast: { ways: fall, pace: 0.5 } };
                const entrance = arrivals(world, seen).entrance(undefined, undefined, 12);
                const times = Array.from({ length: 12 }, (_, at) => entrance!(member(numbered(at + 1)), at)!.at);
                expect(new Set(times).size).toBe(12);
                // Under a camera still over the water, none swims yet; one falling is seen from there
                expect(Math.min(...times)).toBeGreaterThanOrEqual(world.t + (sky ? 0 : plunge));
            }
    });

    it('comes in the way the arrival favours, as soon as it has it', () => {
        const rise = ENTRY.ways.filter(({ way }) => way === 'rise');
        const world = createWorld(1, TANK);
        const entrance = arrivals(world, { cast: { ways: rise, pace: 0 } }).entrance(undefined, undefined, 8);
        for (let at = 0; at < 8; at++)
            expect(entrance?.(member(numbered(at + 1)), at)).toMatchObject({ at: world.t + 2, from: { way: 'rise' } });
    });

    it('swims under the words, never behind them', () => {
        for (let seed = 0; seed < 30; seed++)
            for (const coming of cast(seed, 1)) if (coming?.from) expect(coming.from.middle).toBeGreaterThan(POOL);
    });
});

describe("the visitor's fish let go from the maker", () => {
    /** The preview it leaves, in the tank's pixels. */
    const BOX = { left: 300, right: 420, y: 480, height: 20 };

    /** It swims off (the middle way of three: every draw a half), the planes drifted so. */
    const swumOff = (drift: { x: number; y: number }, box = BOX) => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        const world = createWorld(1, TANK);
        const swimOff = vi.fn(async (..._asked: [unknown, number, number]) => 0.2);
        const fade = vi.fn(async () => {});
        const letGo = { box, facing: 'right', width: 120, swimOff, fade };
        const launch = arrivals(world, { drift }).launch(
            numbered(9),
            letGo as unknown as Parameters<ReturnType<typeof arrivals>['launch']>[1]
        );
        return { launch, swimOff, fade };
    };

    it('takes over where the preview swam to, its plane drifted aside', async () => {
        const still = await swumOff({ x: 0, y: 0 }).launch;
        const drifted = await swumOff({ x: 12, y: -5 }).launch;
        if (still.way !== 'at' || drifted.way !== 'at') throw new Error('not the way asked for');
        expect(still.nose).toBeGreaterThan(BOX.right);
        expect(still.speed).toBeGreaterThan(0);
        expect(drifted).toEqual({ ...still, nose: still.nose - 12, middle: still.middle + 5 });
    });

    it('ends under the words and short of the wall, wherever the planes drifted', async () => {
        const corner = { left: 1050, right: 1170, y: 150, height: 20 };
        const [still, drifted] = await Promise.all([
            swumOff({ x: 0, y: 0 }, corner).launch,
            swumOff({ x: 12, y: -5 }, corner).launch
        ]);
        expect(still.middle).toBeGreaterThan(POOL);
        // Its swim ends at the wall, but for the moment it coasts on
        if (still.way !== 'at') throw new Error('not the way asked for');
        expect(still.nose).toBeCloseTo(TANK.right + still.speed * 0.2, 9);
        expect(drifted.middle).toBeCloseTo(still.middle, 9);
    });

    it('swims for as long as drawn, the pane fading on its way', async () => {
        const { launch, swimOff, fade } = swumOff({ x: 0, y: 0 });
        await launch;
        const { took, wait } = LAUNCH.swim;
        const seconds = (took[0] + took[1]) / 2;
        expect(swimOff.mock.calls[0]?.slice(1)).toEqual([seconds, (seconds * (wait[0] + wait[1])) / 2]);
        expect(fade).not.toHaveBeenCalled();
    });
});
