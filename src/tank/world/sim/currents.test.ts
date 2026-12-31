import { describe, expect, it } from 'vitest';
import { seeded } from '../chance.ts';
import { blow } from './bubbles.ts';
import { CARRIES, drawCurrent, flowAt, letCurrents, reachedIn, swell } from './currents.ts';
import { TANK, fishIn, run, runUntil } from './fixture.ts';
import { scatter } from './meals.ts';
import { STEP } from './place.ts';
import { hold } from './swim.ts';
import { startTurn } from './turning.ts';
import type { Current, Depth, Swimmer, World } from './types.ts';
import { createWorld } from './world.ts';

const SEEDS = Array.from({ length: 60 }, (_, seed) => seed + 1);
/** One as strong as can be, to the right, its front at the left wall at `t0`, with no lull. */
const STRONG: Current = {
    way: 1,
    from: TANK.left,
    t0: 0,
    force: 1,
    speed: 400,
    took: 10,
    peak: 0.3,
    gusts: { count: 1, drop: 0 }
};

/** How far `x` moves in this many seconds with the strongest current, beyond what it does in calm water. */
const carried = (seconds: number, start: (world: World) => () => number) => {
    const [swept, calm] = [true, false].map((isSwept) => {
        const world = createWorld(1, TANK);
        const at = start(world);
        if (isSwept) world.currents.now = { ...STRONG, speed: 1e6 };
        run(world, seconds);
        return at();
    }) as [number, number];
    return swept - calm;
};

/** A bubble blown low in the water: where it is. */
const bubble = (world: World) => {
    blow(world, 400, 690, { marked: false, gold: false }, seeded(3));
    const [blown] = world.bubbles;
    blown!.pops = 1;
    return () => blown!.x;
};
/** A crumb on its way down, or at rest: where it is. */
const crumb = (rests: boolean) => (world: World) => {
    scatter(world, 600);
    const [first] = world.crumbs;
    Object.assign(first!, { wait: 0, sway: 0, rested: rests ? 0 : undefined, rest: 60 });
    return () => first!.x;
};
/** Where a fish has swum to, and what the world draws next, before the first current can come. */
const swum = (isLet: boolean) => {
    const world = createWorld(4, TANK);
    fishIn(world);
    if (isLet) letCurrents(world);
    run(world, 13 - STEP);
    return [world.fish[0]!.x, world.random()];
};

/** The same for a fish from `x`, changed first. */
const drifting = (change: (fish: Swimmer, world: World) => void, x = 300) =>
    carried(5, (world) => {
        const fish = fishIn(world, { x });
        change(fish, world);
        return () => fish.x;
    });

describe('a current', () => {
    it('comes only once let in, then again and again, each in its own time', () => {
        const still = createWorld(1, TANK);
        expect(runUntil(still, 200, () => still.currents.now !== undefined)).toBe(false);
        const waits = SEEDS.slice(0, 12).map((seed) => {
            const world = createWorld(seed, TANK);
            letCurrents(world);
            let came = 0;
            let was: Current | undefined;
            let first = 0;
            run(world, 400, () => {
                const { now } = world.currents;
                if (now && now !== was) {
                    came++;
                    first ||= world.t;
                }
                was = now;
            });
            expect(came).toBeGreaterThanOrEqual(3);
            expect(came).toBeLessThanOrEqual(10);
            expect(first).toBeGreaterThanOrEqual(14);
            expect(first).toBeLessThanOrEqual(51);
            return first.toFixed(1);
        });
        expect(new Set(waits).size).toBeGreaterThan(10);
    });

    it('is another each time: its way, its force, its speed and its gusts', () => {
        const drawn = SEEDS.map((seed) => drawCurrent(seeded(seed), TANK, 0));
        for (const way of [-1, 1] as const) {
            const those = drawn.filter((each) => each.way === way);
            expect(those.length).toBeGreaterThan(15);
            // It comes in at the wall it blows from
            for (const { from } of those) expect(from).toBe(way > 0 ? TANK.left : TANK.right);
        }
        for (const key of ['force', 'speed', 'took', 'peak'] as const)
            expect(new Set(drawn.map((each) => each[key].toFixed(2))).size).toBeGreaterThan(20);
        expect(new Set(drawn.map(({ gusts }) => gusts.count))).toEqual(new Set([1, 2, 3, 4]));
    });

    it('rises from nothing and dies away to nothing, in gusts that never turn it round', () => {
        for (const seed of SEEDS) {
            const current = drawCurrent(seeded(seed), TANK, 0);
            const swells = Array.from({ length: 101 }, (_, at) => swell(current, at / 100));
            expect([swells[0], swells[100], swell(current, -1), swell(current, 2)]).toEqual([0, 0, 0, 0]);
            expect(Math.min(...swells)).toBeGreaterThanOrEqual(0);
            expect(Math.max(...swells)).toBeLessThanOrEqual(1);
            expect(Math.max(...swells)).toBeGreaterThan(0.35);
            // No jump: a hundredth of its time changes it little
            for (let at = 1; at <= 100; at++) expect(Math.abs(swells[at]! - swells[at - 1]!)).toBeLessThan(0.14);
        }
    });

    it('blows harder and weaker by turns, as many gusts as it draws', () => {
        for (const count of [1, 2, 3, 4]) {
            const swells = Array.from({ length: 401 }, (_, at) =>
                swell({ ...STRONG, gusts: { count, drop: 0.5 } }, at / 400)
            );
            const gusts = swells.filter((now, at) => now > (swells[at - 1] ?? 1) && now >= (swells[at + 1] ?? 1));
            expect(gusts.length).toBe(count);
        }
    });

    it('reaches each place in turn, from the side it comes in by', () => {
        const world = createWorld(1, TANK);
        world.currents.now = STRONG;
        expect(reachedIn(STRONG, TANK.left)).toBe(0);
        expect(reachedIn(STRONG, TANK.left + 800)).toBe(2);
        world.t = 1.5;
        expect(flowAt(world, TANK.left + 100)).toBeGreaterThan(0);
        expect(flowAt(world, TANK.left + 800)).toBe(0);
        world.currents.now = { ...STRONG, way: -1, from: TANK.right };
        expect(flowAt(world, TANK.right - 100)).toBeLessThan(0);
        expect(flowAt(world, TANK.left + 100)).toBeCloseTo(0, 10);
    });

    it('leaves once it has died away at the far side, and the next one waits', () => {
        const world = createWorld(1, TANK);
        world.currents.now = STRONG;
        const crossed = (TANK.right - TANK.left) / 400;
        run(world, crossed + 9.8);
        expect(world.currents.now).toBe(STRONG);
        run(world, 0.5);
        expect(world.currents.now).toBeUndefined();
        expect(world.currents.next).toBeGreaterThan(34);
        expect(world.currents.next).toBeLessThanOrEqual(110);
    });

    it('carries the fish the way it flows, the near ones the furthest, never faster than CARRIES', () => {
        const far = ([0, 1, 2] as Depth[]).map((depth) =>
            carried(5, (world) => {
                const fish = fishIn(world, { x: 300, depth });
                return () => fish.x;
            })
        );
        expect(far[0]).toBeGreaterThan(10);
        expect(far[1]).toBeGreaterThan(far[0]!);
        expect(far[2]).toBeGreaterThan(far[1]!);
        far.forEach((by, depth) => expect(by).toBeLessThan(5 * CARRIES[depth]!));
    });

    it('carries a fish as readily as it lets it, but none held, nor on its way in past a wall', () => {
        const [readily, hardly] = [1.2, 0.6].map((drift) =>
            drifting((fish) => {
                const { swim } = fish.personality;
                fish.personality = { ...fish.personality, swim: { ...swim, habits: { ...swim.habits, drift } } };
            })
        ) as [number, number];
        expect(readily).toBeCloseTo(hardly * 2, 0);
        const held = drifting((fish, world) => {
            hold(world, fish.id);
            fish.going = 0;
        });
        expect(held).toBe(0);
        // Far past the left wall: still on its way in five seconds later
        expect(drifting(() => undefined, -600)).toBe(0);
    });

    it('lets go of a fish that turns as gently as the fish slows, and takes it up again as it sets off', () => {
        const world = createWorld(1, TANK);
        const fish = fishIn(world, { x: 700 });
        world.currents.now = { ...STRONG, speed: 1e6, took: 30 };
        run(world, 8);
        startTurn(world, fish, true, 500);
        const across: number[] = [];
        let was = fish.x;
        run(world, 8, () => {
            // Where the turn puts it down is no swim of its own
            if (Math.abs(fish.x - was) < 5) across.push((fish.x - was) / STEP);
            was = fish.x;
        });
        const jolts = across.slice(1).map((speed, at) => Math.abs(speed - across[at]!));
        expect(Math.max(...jolts)).toBeLessThan(6);
        expect(Math.min(...across.map(Math.abs))).toBeLessThan(1);
    });

    it('leaves the fish their own ways to turn round at a wall: no more give up for a snap in one', () => {
        const snaps = [true, false].map((isSwept) => {
            const turns = SEEDS.flatMap((seed) => {
                const world = createWorld(seed, TANK);
                const fish = fishIn(world, { x: 1150 });
                if (isSwept) world.currents.now = { ...STRONG, speed: 1e6, took: 60 };
                runUntil(world, 40, () => fish.turn !== undefined);
                return fish.turn ? [fish.turn.style] : [];
            });
            expect(turns.length).toBeGreaterThan(SEEDS.length * 0.9);
            return turns.filter((style) => style === 'snap').length / turns.length;
        }) as [number, number];
        expect(snaps[0]).toBeLessThanOrEqual(snaps[1] + 0.05);
    });

    it('lifts the nose of a fish that swims against it, lowers that of one that goes along, and turns none round', () => {
        const tilt = { gain: 0.3, most: 12, ease: 4 };
        const pitches = (['left', 'right'] as const).map((facing) => {
            const world = createWorld(1, TANK);
            const fish = fishIn(world, { x: 700, facing });
            fish.personality = { ...fish.personality, swim: { ...fish.personality.swim, tilt } };
            world.currents.now = { ...STRONG, speed: 1e6 };
            run(world, 3);
            expect(fish.facing).toBe(facing);
            return fish.pitch;
        });
        expect(pitches[0]).toBeGreaterThan(4);
        expect(pitches[1]).toBeLessThan(-4);
        for (const pitch of pitches) expect(Math.abs(pitch)).toBeLessThanOrEqual(tilt.most);
    });

    it('carries a bubble as it rises and a crumb as it sinks, not one that lies on the sand', () => {
        expect(carried(4, bubble)).toBeGreaterThan(60);
        expect(carried(4, crumb(false))).toBeGreaterThan(40);
        expect(carried(4, crumb(true))).toBe(0);
        // Each as far as it lets it: no two bubbles of a stream abreast
        const world = createWorld(1, TANK);
        for (let k = 0; k < 20; k++) blow(world, 400, 690, { marked: false, gold: false }, world.random);
        expect(new Set(world.bubbles.map((each) => each.carried.toFixed(0))).size).toBeGreaterThan(10);
    });

    it('keeps everything between the walls', () => {
        for (const seed of SEEDS.slice(0, 10)) {
            const world = createWorld(seed, TANK);
            const fish = [100, 700, 1300].map((x, at) => fishIn(world, { id: String(at), x, line: 200 + 100 * at }));
            world.currents.now = { ...STRONG, speed: 1e6, took: 30 };
            scatter(world, 1380);
            run(world, 30, () => {
                for (const { x, width } of fish) {
                    expect(x + width).toBeLessThanOrEqual(TANK.right + 1);
                    expect(x).toBeGreaterThanOrEqual(TANK.left - 1);
                }
                for (const { x, age } of world.crumbs) if (age > 0) expect(x).toBeLessThanOrEqual(TANK.right);
            });
        }
    });

    it('draws from a sequence of its own: the fish swim the same with it to come', () => {
        expect(swum(true)).toEqual(swum(false));
    });
});
