import { describe, expect, it } from 'vitest';
import { PLAIN_SWIM } from '../personality.ts';
import type { Appetite } from '../personality.ts';
import { bubbleMouth } from './bubbles.ts';
import { addFish } from './entering.ts';
import { GULP_TIME, MAX_CRUMBS, PINCH, mouthOpen } from './crumbs.ts';
import { PLAIN_APPETITE, TANK, strokes } from './fixture.ts';
import { full, pinchNews, scatter } from './meals.ts';
import { STEP } from './place.ts';
import { hold } from './swim.ts';
import type { Depth, Swimmer, World } from './types.ts';
import { advance, createWorld, resize } from './world.ts';

/** A fish that swims the plain way and eats as `appetite` says, its line's top at `line`, facing `facing`, its left
 * edge at `x`. */
function fishIn(
    world: World,
    {
        id = 'a',
        x = 600,
        line = 400,
        facing = 'right',
        depth = 1,
        appetite = {}
    }: {
        id?: string;
        x?: number;
        line?: number;
        facing?: Swimmer['facing'];
        depth?: Depth;
        appetite?: Partial<Appetite>;
    } = {}
): Swimmer {
    const personality = { turn: 'u' as const, swim: PLAIN_SWIM, appetite: { ...PLAIN_APPETITE, ...appetite } };
    const fish = addFish(world, { id, personality, width: 80, height: 18, count: 8, depth });
    fish.x = x;
    fish.facing = facing;
    fish.lane = (line - fish.bob - TANK.top) / (TANK.bottom - TANK.top - 2 * fish.bob);
    fish.line = line;
    return fish;
}

/** A flat sand line `top` pixels down, the tank's width. */
const sandAt = (top: number) => ({ left: 0, step: 10, tops: Array.from({ length: 150 }, () => top) });

/** Moves the world on, a step at a time, until `done` or `seconds` have gone by. */
function runUntil(world: World, seconds: number, done: () => boolean): boolean {
    for (let t = 0; t < seconds; t += STEP) {
        advance(world, STEP);
        if (done()) return true;
    }
    return false;
}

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
        const world = createWorld(2, TANK);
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

    it('keeps crumbs on the sand as it is drawn again', () => {
        const world = createWorld(10, { ...TANK, sand: sandAt(760) });
        scatter(world, 700);
        runUntil(world, 60, () => world.crumbs.every(({ rested }) => rested !== undefined));
        resize(world, { ...TANK, sand: sandAt(640) });
        for (const crumb of world.crumbs) expect(crumb.y).toBe(640);
    });
});
