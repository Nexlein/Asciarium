import { describe, expect, it } from 'vitest';
import { seeded } from '../chance.ts';
import { CHASERS, GULP_TIME, MAX_CRUMBS, PINCH, drawPinch, mealFor, mouthOpen, moveCrumb } from './feeding.ts';
import type { Crumb } from './feeding.ts';
import { GLYPHS } from '../glyphs.ts';
import { PLAIN_APPETITE, PLAIN_SWIM } from '../personality.ts';
import type { Appetite } from '../personality.ts';
import { STEP, addFish, advance, createWorld, full, hold, pinchNews, resize, scatter } from '../sim.ts';
import type { Depth, Swimmer, Tank, World } from '../sim.ts';

/** A wide tank: fish swim between 40 and 1400 px across, 120 and 700 px down; the surface at 30 px. */
const TANK: Tank = { left: 40, right: 1400, top: 120, bottom: 700, surface: 30 };

/** A crumb drawn for a test, sinking from `y`. */
function crumbAt(x: number, y: number): Crumb {
    const [crumb] = drawPinch(seeded(3), { x, top: y }, 0, 0, Infinity);
    return { ...crumb!, x, y, centre: x, wait: 0 };
}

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

/** A sand line a step down at 500 px across. */
const sand = (x: number) => (x < 500 ? 590 : 600);

/** A flat sand line `top` pixels down, the tank's width. */
const sandAt = (top: number) => ({ left: 0, step: 10, tops: Array.from({ length: 150 }, () => top) });

/** A crumb `seconds` in the water. */
const age = (crumb: Crumb, seconds: number) => ({ ...crumb, age: seconds });

/** Moves the world on, a step at a time, until `done` or `seconds` have gone by. */
function runUntil(world: World, seconds: number, done: () => boolean): boolean {
    for (let t = 0; t < seconds; t += STEP) {
        advance(world, STEP);
        if (done()) return true;
    }
    return false;
}

describe('a pinch', () => {
    it('holds a few crumbs, none round as a bubble, scattered about where it fell, at the surface, trickling in', () => {
        for (let seed = 1; seed <= 40; seed++) {
            const crumbs = drawPinch(seeded(seed), { x: 500, top: 30 }, 7, 100, Infinity);
            expect(crumbs.length).toBeGreaterThanOrEqual(PINCH.count[0]);
            expect(crumbs.length).toBeLessThanOrEqual(PINCH.count[1]);
            crumbs.forEach((crumb, at) => {
                expect(crumb.id).toBe(100 + at);
                expect(crumb.pinch).toBe(7);
                expect(GLYPHS.crumb).toContain(crumb.glyph);
                expect(GLYPHS.round).not.toContain(crumb.glyph);
                expect(Math.abs(crumb.x - 500)).toBeLessThanOrEqual(PINCH.scatter[1]);
                expect(crumb.y).toBe(30);
                expect(crumb.wait).toBeLessThanOrEqual(PINCH.trickle);
            });
        }
    });

    it('draws its crumbs in their own ways: two seeds give two pinches', () => {
        const one = drawPinch(seeded(1), { x: 500, top: 30 }, 0, 0, Infinity);
        const two = drawPinch(seeded(2), { x: 500, top: 30 }, 0, 0, Infinity);
        expect(one).not.toEqual(two);
    });
});

describe('a crumb', () => {
    const walls = { left: 40, right: 1400 };

    it('waits its turn, then sinks, swaying about its line, slowly at first', () => {
        const crumb = { ...crumbAt(500, 30), wait: 0.2, drift: 0 };
        moveCrumb(crumb, 0.1, walls, () => 600);
        expect(crumb.y).toBe(30);
        let last = crumb.y;
        const falls: number[] = [];
        for (let t = 0; t < 3; t += STEP) {
            moveCrumb(crumb, STEP, walls, () => 600);
            expect(Math.abs(crumb.x - 500)).toBeLessThanOrEqual(crumb.sway + 1e-9);
            falls.push(crumb.y - last);
            last = crumb.y;
        }
        expect(crumb.y).toBeGreaterThan(30);
        expect(falls.at(-1)!).toBeGreaterThan(falls[5]!);
    });

    it('rests on the sand where it lands, fades there, and goes', () => {
        const crumb = crumbAt(500, 580);
        let left = true;
        for (let t = 0; t < 30 && left; t += STEP) left = moveCrumb(crumb, STEP, walls, sand);
        expect(left).toBe(false);
        expect(crumb.y).toBe(sand(crumb.x));
        expect(crumb.opacity).toBe(0);
    });

    it('keeps inside the walls, however it drifts', () => {
        const crumb = { ...crumbAt(45, 30), drift: -6, sway: 16 };
        for (let t = 0; t < 10; t += STEP) moveCrumb(crumb, STEP, walls, () => 2000);
        expect(crumb.x).toBeGreaterThanOrEqual(walls.left);
    });
});

describe('who goes for a crumb', () => {
    const eater = { mouth: { x: 500, y: 400 }, notice: 0.5, sight: 300, reach: { top: 120, bottom: 710 } };

    it('the nearest it sees: in the water long enough, within sight, at a height it reaches', () => {
        const near = age(crumbAt(560, 400), 1);
        const far = age(crumbAt(700, 400), 1);
        expect(mealFor(eater, [far, near], new Map())).toBe(near);
        expect(mealFor(eater, [age(near, 0.2)], new Map())).toBeUndefined();
        expect(mealFor(eater, [age(crumbAt(900, 400), 1)], new Map())).toBeUndefined();
        expect(mealFor(eater, [age(crumbAt(520, 60), 1)], new Map())).toBeUndefined();
        expect(mealFor(eater, [{ ...near, rested: 0 }], new Map())).toBeUndefined();
    });

    it('none sought by CHASERS fish already: the next crumb instead', () => {
        const near = age({ ...crumbAt(560, 400), id: 1 }, 1);
        const next = age({ ...crumbAt(620, 400), id: 2 }, 1);
        expect(mealFor(eater, [near, next], new Map([[1, CHASERS]]))).toBe(next);
        expect(mealFor(eater, [near, next], new Map([[1, CHASERS - 1]]))).toBe(near);
    });
});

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

    it('a hungry fish goes for a crumb it sees, takes it at its mouth, gulps, and is less hungry', () => {
        const world = createWorld(2, TANK);
        const fish = fishIn(world);
        scatter(world, 760);
        const pinch = world.crumbs.length;
        expect(runUntil(world, 40, () => fish.feed.gulp > 0)).toBe(true);
        expect(mouthOpen(fish.feed.gulp)).toBe(true);
        expect(world.crumbs.length).toBe(pinch - 1);
        expect(fish.feed.hunger).toBeLessThan(1);
        expect(world.bubbles.length).toBeGreaterThan(0);
        advance(world, GULP_TIME);
        expect(mouthOpen(fish.feed.gulp)).toBe(false);
    });

    it('turns round for a crumb behind it', () => {
        const world = createWorld(3, TANK);
        const fish = fishIn(world, { x: 900 });
        scatter(world, 700);
        expect(runUntil(world, 30, () => fish.facing === 'left')).toBe(true);
    });

    it('lets the crumbs go by: a far fish, a fish looked at, a fish not hungry enough', () => {
        const world = createWorld(4, TANK);
        const far = fishIn(world, { id: 'far', depth: 0 });
        const held = fishIn(world, { id: 'held', line: 300 });
        const fed = fishIn(world, { id: 'full', line: 500, appetite: { start: 0.2, want: 0.8 } });
        hold(world, 'held');
        scatter(world, 700);
        runUntil(world, 20, () => false);
        for (const fish of [far, held, fed]) {
            expect(fish.feed.meal).toBeUndefined();
            expect(fish.feed.gulp).toBe(0);
        }
    });

    it('a fish full swims slower a while', () => {
        const world = createWorld(5, TANK);
        const fish = fishIn(world, { appetite: { start: 0.6, bites: 1 } });
        scatter(world, 760);
        expect(runUntil(world, 40, () => fish.feed.sated > 0)).toBe(true);
        expect(fish.feed.hunger).toBeLessThan(0.05);
        expect(fish.feed.meal).toBeUndefined();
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
        expect(runUntil(world, 20, () => fish.feed.meal !== undefined && Math.abs(fish.lane - lane) > 0.1)).toBe(true);
        expect(runUntil(world, 90, () => fish.feed.meal === undefined && Math.abs(fish.lane - lane) < 1e-6)).toBe(true);
    });

    it('keeps crumbs on the sand as it is drawn again', () => {
        const world = createWorld(10, { ...TANK, sand: sandAt(760) });
        scatter(world, 700);
        runUntil(world, 60, () => world.crumbs.every(({ rested }) => rested !== undefined));
        resize(world, { ...TANK, sand: sandAt(640) });
        for (const crumb of world.crumbs) expect(crumb.y).toBe(640);
    });
});
