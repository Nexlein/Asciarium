import { describe, expect, it } from 'vitest';
import { bubbleMouth } from './bubbles.ts';
import { GULP_TIME, MAX_CRUMBS, PINCH, mouthOpen } from './crumbs.ts';
import { TANK, fishIn, runUntil, strokes } from './fixture.ts';
import { clearSand, full, leftovers, pinchNews, scatter } from './meals.ts';
import { STEP } from './place.ts';
import { hold } from './swim.ts';
import { advance, createWorld, resize } from './world.ts';

/** A flat sand line `top` pixels down, the tank's width. */
const sandAt = (top: number) => ({ left: 0, step: 10, tops: Array.from({ length: 150 }, () => top) });

/** A world with a pinch of crumbs, all on the sand, none faded yet. */
const crumbsOnSand = (seed: number) => {
    const world = createWorld(seed, { ...TANK, sand: sandAt(TANK.surface + 40) });
    scatter(world, 700);
    for (const crumb of world.crumbs) crumb.rest = 30;
    runUntil(world, 10, () => world.crumbs.every(({ rested }) => rested !== undefined));
    return world;
};

describe('feeding the fish', () => {
    it('drops a pinch at the surface where asked, a ring on the water there, in the tank', () => {
        const world = createWorld(1, TANK);
        scatter(world, 2000);
        expect(world.crumbs.length).toBeGreaterThan(0);
        for (const crumb of world.crumbs) expect(crumb.y).toBe(TANK.surface);
        expect(world.ripples.at(-1)).toMatchObject({ x: TANK.right, y: TANK.surface });
    });

    it('holds MAX_CRUMBS crumbs at most: a pinch drops what there is room for, then none, and no crumb goes', () => {
        const world = createWorld(1, TANK);
        let dropped = 0;
        while (world.crumbs.length < MAX_CRUMBS - PINCH.count[1]) dropped += scatter(world, 300 + world.pinchId * 50);
        const before = world.crumbs.map(({ id }) => id);
        dropped += scatter(world, 900);
        dropped += scatter(world, 950);
        expect(world.crumbs.length).toBe(MAX_CRUMBS);
        expect(dropped).toBe(MAX_CRUMBS);
        expect(world.crumbs.slice(0, before.length).map(({ id }) => id)).toEqual(before);
        expect(full(world)).toBe(true);
        const ripples = world.ripples.length;
        expect(scatter(world, 1000)).toBe(0);
        expect(world.crumbs.length).toBe(MAX_CRUMBS);
        expect(world.ripples).toHaveLength(ripples);
    });

    it('drops only the room left: one crumb, a pinch of its own, told of like any other', () => {
        const world = createWorld(4, TANK);
        while (!full(world)) scatter(world, 300 + world.pinchId * 50);
        // One eaten
        world.crumbs = world.crumbs.slice(1);
        const pinch = world.pinchId;
        expect(scatter(world, 800)).toBe(1);
        expect(world.crumbs.at(-1)!.pinch).toBe(pinch);
        expect(full(world)).toBe(true);
        runUntil(world, 6, () => false);
        const news = pinchNews(world);
        expect(news).toHaveLength(pinch + 1);
        expect(news.at(-1)).toEqual({ fish: 0 });
    });

    it('has room again once the crumbs on the sand have faded', () => {
        const world = createWorld(11, TANK);
        while (!full(world)) scatter(world, 300 + world.pinchId * 60);
        runUntil(world, 40, () => !full(world));
        expect(full(world)).toBe(false);
    });

    it.each([
        ['right', 760],
        ['left', 420]
    ] as const)("lets a bubble out of the fish's mouth as it takes a crumb, facing %s", (facing, crumbs) => {
        const world = createWorld(4, TANK);
        const fish = fishIn(world, { facing });
        scatter(world, crumbs);
        expect(runUntil(world, 40, () => fish.eating.gulp > 0)).toBe(true);
        expect(fish.facing).toBe(facing);
        const mouth = bubbleMouth(fish, facing === 'right');
        const bubble = world.bubbles.at(-1)!;
        // It has swayed and risen for a step at most
        expect(Math.abs(bubble.x - mouth.x)).toBeLessThan(2);
        expect(Math.abs(bubble.y - mouth.y)).toBeLessThan(2);
    });

    it('a hungry fish goes for a crumb it sees, takes it at its mouth, gulps, and is less hungry', () => {
        const world = createWorld(2, TANK);
        const fish = fishIn(world);
        scatter(world, 760);
        const pinch = world.crumbs.length;
        expect(runUntil(world, 40, () => fish.eating.gulp > 0)).toBe(true);
        expect(mouthOpen(fish.eating.gulp)).toBe(true);
        expect(world.crumbs.length).toBe(pinch - 1);
        expect(fish.eating.hunger).toBeLessThan(1);
        expect(world.bubbles.length).toBeGreaterThan(0);
        advance(world, GULP_TIME);
        expect(mouthOpen(fish.eating.gulp)).toBe(false);
    });

    it('turns round for a crumb behind it', () => {
        const world = createWorld(3, TANK);
        const fish = fishIn(world, { x: 900 });
        scatter(world, 700);
        expect(runUntil(world, 30, () => fish.facing === 'left')).toBe(true);
    });

    it('hungry in the middle of a hop, comes down from it smoothly, then goes for the crumb and eats it', () => {
        const world = createWorld(2, TANK);
        const fish = fishIn(world);
        // Not hungry while the crumbs sink in its sight; then hungry at the top of its hop
        fish.eating.hunger = 0;
        scatter(world, 760);
        runUntil(world, 3, () => false);
        fish.move.now = { kind: 'hop', left: 1, took: 1, height: 20 };
        runUntil(world, 0.5, () => false);
        expect(fish.lift).toBeGreaterThan(19);
        fish.eating.hunger = 1;
        const falling = strokes(world, fish, 0.4);
        expect(fish.eating.meal).toBeUndefined();
        // The hop over, it goes for the crumb at once, and takes it
        falling.push(...strokes(world, fish, 0.2));
        expect(fish.eating.meal).toBeDefined();
        // A hop goes by about a pixel a step, and its line follows a crumb by under 1.5: more is a jump
        for (const { down } of falling) expect(down).toBeLessThan(3);
        expect(runUntil(world, 40, () => fish.eating.gulp > 0)).toBe(true);
    });

    it('leaves the crumb to another hungry fish while it hops', () => {
        const world = createWorld(2, TANK);
        const hops = fishIn(world);
        const other = fishIn(world, { id: 'b', x: 1000, facing: 'left' });
        for (const fish of [hops, other]) fish.eating.hunger = 0;
        scatter(world, 840);
        runUntil(world, 3, () => false);
        hops.move.now = { kind: 'hop', left: 1, took: 1, height: 20 };
        for (const fish of [hops, other]) fish.eating.hunger = 1;
        advance(world, STEP);
        expect([hops.eating.meal, other.eating.meal !== undefined]).toEqual([undefined, true]);
    });

    it('lets the crumbs go by: a far fish, a fish looked at, a fish not hungry enough', () => {
        const world = createWorld(4, TANK);
        const far = fishIn(world, { id: 'far', depth: 0 });
        const held = fishIn(world, { id: 'held', line: 300 });
        const fed = fishIn(world, { id: 'full', line: 500, appetite: { start: 0.2, want: 0.8 } });
        hold(world, 'held');
        scatter(world, 700);
        // At every step: once the crumbs are gone, a fish that ate shows nothing of it
        const ate = new Set<string>();
        runUntil(world, 20, () => {
            for (const { id, eating } of [far, held, fed])
                if (eating.meal !== undefined || eating.gulp > 0) ate.add(id);
            return false;
        });
        expect([...ate]).toEqual([]);
    });

    it('a fish full swims slower a while', () => {
        const world = createWorld(5, TANK);
        const fish = fishIn(world, { appetite: { start: 0.6, bites: 1 } });
        scatter(world, 760);
        expect(runUntil(world, 40, () => fish.eating.sated > 0)).toBe(true);
        expect(fish.eating.hunger).toBeLessThan(0.05);
        expect(fish.eating.meal).toBeUndefined();
        advance(world, 1);
        expect(fish.pace).toBeLessThan(0.75);
    });

    it('tells how many fish went for a pinch, once, a few seconds after it fell', () => {
        const world = createWorld(6, TANK);
        fishIn(world, { id: 'a' });
        fishIn(world, { id: 'b', line: 300, x: 500 });
        fishIn(world, { id: 'c', line: 500, appetite: { start: 0.1 } });
        scatter(world, 700);
        expect(pinchNews(world)).toEqual([]);
        runUntil(world, 5.5, () => false);
        const [news] = pinchNews(world);
        expect(news?.fish).toBe(2);
        expect(pinchNews(world)).toEqual([]);
    });

    it('tells of a pinch no fish went for', () => {
        const world = createWorld(7, TANK);
        scatter(world, 700);
        runUntil(world, 5.5, () => false);
        expect(pinchNews(world)).toEqual([{ fish: 0 }]);
    });

    it('rests crumbs on the sand under them', () => {
        const world = createWorld(8, {
            ...TANK,
            sand: { left: 0, step: 10, tops: Array.from({ length: 150 }, () => 760) }
        });
        scatter(world, 700);
        runUntil(world, 60, () => world.crumbs.every(({ rested }) => rested !== undefined));
        for (const crumb of world.crumbs) expect(crumb.y).toBe(760);
    });

    it('goes back to the height it swam at once no crumb is left for it', () => {
        const world = createWorld(9, TANK);
        const fish = fishIn(world, { line: 500, appetite: { bites: 99 } });
        const lane = fish.lane;
        scatter(world, 760);
        expect(runUntil(world, 20, () => fish.eating.meal !== undefined && Math.abs(fish.lane - lane) > 0.1)).toBe(
            true
        );
        expect(runUntil(world, 90, () => fish.eating.meal === undefined && Math.abs(fish.lane - lane) < 1e-6)).toBe(
            true
        );
    });

    it('leaves those on the sand to what lives there: not those in the water, nor those that fade', () => {
        const world = crumbsOnSand(11);
        const all = world.crumbs.length;
        expect(leftovers(world)).toHaveLength(all);
        const [first] = world.crumbs;
        first!.rest = 0;
        expect(leftovers(world)).toHaveLength(all - 1);
        scatter(world, 200);
        expect(world.crumbs.length).toBeGreaterThan(all);
        expect(leftovers(world)).toHaveLength(all - 1);
    });

    it('lets one eaten there go in a few bites, a time of its own each', () => {
        const took = new Set<string>();
        for (let seed = 1; seed < 20; seed++) {
            const world = crumbsOnSand(seed);
            const [first, ...others] = world.crumbs;
            clearSand(world, [first!.id], []);
            expect(leftovers(world)).toEqual(others);
            const from = world.t;
            runUntil(world, 3, () => !world.crumbs.includes(first!));
            expect(world.t - from).toBeGreaterThan(0.25);
            expect(world.t - from).toBeLessThan(1);
            expect(world.crumbs).toEqual(others);
            took.add((world.t - from).toFixed(2));
        }
        expect(took.size).toBeGreaterThan(8);
    });

    it('keeps one that something is on its way to till it can be there, not for ever', () => {
        const world = crumbsOnSand(12);
        const [first, second] = world.crumbs;
        for (const crumb of [first!, second!]) Object.assign(crumb, { rest: crumb.rested! + 2, fade: 1 });
        clearSand(world, [], [{ id: first!.id, seconds: 8 }]);
        // A little longer than asked: what comes may be a frame or two late
        runUntil(world, 8.5, () => false);
        expect(leftovers(world)).toContain(first);
        expect(world.crumbs).not.toContain(second);
        runUntil(world, 2.4, () => false);
        expect(world.crumbs).not.toContain(first);
    });

    it('keeps crumbs on the sand as it is drawn again', () => {
        const world = createWorld(10, { ...TANK, sand: sandAt(760) });
        scatter(world, 700);
        runUntil(world, 60, () => world.crumbs.every(({ rested }) => rested !== undefined));
        resize(world, { ...TANK, sand: sandAt(640) });
        for (const crumb of world.crumbs) expect(crumb.y).toBe(640);
        // In the tank too, narrower now: what eats there goes no further
        resize(world, { ...TANK, right: 500, sand: sandAt(640) });
        for (const crumb of world.crumbs) expect(crumb.x).toBeLessThanOrEqual(500);
    });
});
