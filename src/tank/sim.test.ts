import { describe, expect, it } from 'vitest';
import {
    STEP,
    addFish,
    advance,
    bubbleLooks,
    clamp,
    createWorld,
    endTurns,
    hold,
    lineBox,
    release,
    removeFish,
    resize,
    ripple,
    setVents,
    tap
} from './sim.ts';
import { drawOne, drawUpTo, seeded, shuffled } from './chance.ts';
import type { Bubble, Depth, Swimmer, Tank, World } from './sim.ts';
import { GLYPHS } from './glyphs.ts';
import { personalityOf } from './personality.ts';
import { TURN_STYLES, poseOf } from './turns.ts';
import type { TurnStyle } from './turns.ts';

/** A wide tank: fish swim between 40 and 1400 px across, 120 and 700 px down; bubbles pop at 30 px. */
const TANK: Tank = { left: 40, right: 1400, top: 120, bottom: 700, surface: 30 };

describe('time', () => {
    it('moves in whole steps: a frame shorter than a step waits for the next one', () => {
        const world = createWorld(1, TANK);
        advance(world, STEP / 2);
        expect(world.t).toBe(0);
        advance(world, STEP / 2);
        expect(world.t).toBeCloseTo(STEP, 9);
    });

    it('takes a frame time that is no time (NaN, negative) as nothing, and moves on at the next frame', () => {
        const world = createWorld(1, TANK);
        advance(world, Number.NaN);
        advance(world, -1);
        expect(world.t).toBe(0);
        advance(world, STEP);
        expect(world.t).toBeCloseTo(STEP, 9);
    });

    it('skips a long gap, a tab left in the background, instead of replaying it', () => {
        const world = createWorld(1, TANK);
        advance(world, 10);
        expect(world.t).toBeLessThanOrEqual(0.25);
        advance(world, STEP);
        expect(world.t).toBeLessThanOrEqual(0.25 + STEP);
    });
});

/** Where every fish is after `seconds`, in a world of `count` fish made from `seed`. */
function pathOf(seed: number, count: number, seconds: number): string[] {
    const world = createWorld(seed, TANK);
    for (let i = 0; i < count; i++) addFish(world, { id: `f${i}`, width: 80, height: 18, count: 8, depth: 1 });
    for (let t = 0; t < seconds; t += 0.2) advance(world, 0.2);
    return world.fish.map((fish) => `${fish.x.toFixed(3)},${fish.y.toFixed(3)},${fish.facing}`);
}

describe('the random', () => {
    it('is seeded: one seed gives one path, another seed another', () => {
        expect(pathOf(3, 6, 30)).toEqual(pathOf(3, 6, 30));
        expect(pathOf(4, 6, 30)).not.toEqual(pathOf(3, 6, 30));
    });

    it('draws a whole number from 0 to the highest, and one of a list: none from an empty one', () => {
        expect([0, 0.5, 0.999_999].map((roll) => drawUpTo(() => roll, 359))).toEqual([0, 180, 359]);
        expect([0, 0.999_999].map((roll) => drawOne(() => roll, ['a', 'b', 'c']))).toEqual(['a', 'c']);
        expect(drawOne(() => 0.5, [])).toBeUndefined();
    });

    it('shuffles a list into an order drawn, keeping every entry, the list itself untouched', () => {
        const list = ['a', 'b', 'c', 'd'];
        // Highest draws keep each entry where it is; lowest ones rotate the list by one
        expect(shuffled(list, () => 0.999_999)).toEqual(['a', 'b', 'c', 'd']);
        expect(shuffled(list, () => 0)).toEqual(['b', 'c', 'd', 'a']);
        expect(shuffled(list, seeded(3)).toSorted()).toEqual(list);
        expect(list).toEqual(['a', 'b', 'c', 'd']);
    });
});

describe('a value kept in a range', () => {
    it('stays inside, takes the nearest end outside, and the low end when there is no room', () => {
        expect([clamp(5, 0, 10), clamp(-3, 0, 10), clamp(12, 0, 10)]).toEqual([5, 0, 10]);
        expect(clamp(5, 12, 10)).toBe(12);
    });
});

describe('a fish', () => {
    it('swims the way it faces', () => {
        const world = createWorld(1, TANK);
        const fish = addFish(world, { id: 'a', width: 80, height: 18, count: 8, depth: 1 });
        fish.x = 700;
        advance(world, 0.2);
        const { x } = fish;
        advance(world, 0.2);
        expect(Math.sign(fish.x - x)).toBe(fish.facing === 'right' ? 1 : -1);
    });

    it('takes the emptiest stretch of water: ten fish spread over the whole height', () => {
        const world = createWorld(2, TANK);
        for (let i = 0; i < 10; i++) addFish(world, { id: `f${i}`, width: 80, height: 18, count: 8, depth: 1 });
        const gaps: number[] = [];
        let previous = TANK.top;
        for (const line of [...world.fish.map((fish) => fish.line).toSorted((a, b) => a - b), TANK.bottom]) {
            gaps.push(line - previous);
            previous = line;
        }
        expect(Math.max(...gaps)).toBeLessThanOrEqual((TANK.bottom - TANK.top) / 5);
    });

    it('starts clear of the others where the tank has room: no two texts cross, on any plane', () => {
        // Font sizes of a wide screen, far to near: a fish's height (FISH_SIZE in render.ts)
        const heights = [14, 18, 23] as const;
        for (const seed of [1, 2, 3, 4, 5]) {
            const world = createWorld(seed, TANK);
            for (let i = 0; i < 24; i++) {
                const depth = (i % 3) as Depth;
                addFish(world, { id: `f${i}`, width: 60 + ((i * 37) % 140), height: heights[depth], count: 8, depth });
            }
            const crossing: string[] = [];
            for (const [i, a] of world.fish.entries())
                for (const b of world.fish.slice(i + 1)) {
                    const level = a.y < b.y + heights[b.depth] && b.y < a.y + heights[a.depth];
                    const across = a.x < b.x + b.width && b.x < a.x + a.width;
                    if (level && across) crossing.push(`seed ${seed}: ${a.id} and ${b.id}`);
                }
            expect(crossing).toEqual([]);
        }
    });

    it('starts whole between the walls, even where fish crowd a narrow tank', () => {
        const narrow: Tank = { left: 40, right: 300, top: 120, bottom: 700, surface: 30 };
        const world = createWorld(5, narrow);
        const out: string[] = [];
        for (let i = 0; i < 30; i++) {
            const { id, x, width } = addFish(world, { id: `f${i}`, width: 80, height: 18, count: 8, depth: 1 });
            if (x < narrow.left || x + width > narrow.right) out.push(`${id} at ${x}`);
        }
        expect(out).toEqual([]);
    });

    it('stays whole inside the tank, whatever its plane and size', () => {
        const world = createWorld(7, TANK);
        for (let i = 0; i < 12; i++)
            addFish(world, { id: `f${i}`, width: 40 + i * 10, height: 18, count: 8, depth: (i % 3) as Depth });
        const outside: string[] = [];
        for (let i = 0; i < 10_000; i++) {
            advance(world, STEP);
            for (const { id, x, y, width } of world.fish)
                if (x < TANK.left || x + width > TANK.right || y < TANK.top || y > TANK.bottom)
                    outside.push(`${id} at ${x},${y}, step ${i}`);
        }
        expect(outside).toEqual([]);
    });
});

/** A fish let into a world of its own at this point, facing right. */
function letGo(at: { x: number; y: number }): ReturnType<typeof addFish> {
    return addFish(
        createWorld(1, TANK),
        { id: 'a', width: 80, height: 18, count: 8, depth: 1 },
        { ...at, facing: 'right' }
    );
}

describe('a fish let into the water', () => {
    it('starts where it was let go, about that high, facing the way it was told', () => {
        const fish = letGo({ x: 300, y: 400 });
        expect(fish.x).toBe(300);
        expect(Math.abs(fish.y - 400)).toBeLessThanOrEqual(fish.bob);
        expect(fish.facing).toBe('right');
    });

    it('let go outside the water, starts at its nearest edge, whole', () => {
        const fish = letGo({ x: 5000, y: 10 });
        expect(fish.x).toBe(TANK.right - fish.width);
        expect(fish.y).toBeGreaterThanOrEqual(TANK.top);
        expect(fish.y).toBeLessThanOrEqual(TANK.top + 2 * fish.bob);
    });

    it('starts at rest and speeds up step by step to its cruise in under a second, with no jump', () => {
        const world = createWorld(1, TANK);
        const fish = addFish(
            world,
            { id: 'a', width: 80, height: 18, count: 8, depth: 1 },
            { x: 300, y: 400, facing: 'right' }
        );
        const starting = strokes(world, fish, 0.7);
        expect(starting[0]?.across).toBeLessThan(fish.speed * STEP * 0.1);
        for (let i = 1; i < starting.length; i++)
            expect(starting[i]?.across).toBeGreaterThanOrEqual(starting[i - 1]?.across ?? 0);
        expect(starting.at(-1)?.across).toBeCloseTo(fish.speed * STEP, 9);
        for (const { down } of starting) expect(down).toBeLessThanOrEqual(1);
    });
});

describe('a fish taken out', () => {
    it('leaves the world, and its hold with it', () => {
        const world = createWorld(1, TANK);
        addFish(world, { id: 'a', width: 80, height: 18, count: 8, depth: 1 });
        addFish(world, { id: 'b', width: 80, height: 18, count: 8, depth: 1 });
        hold(world, 'a');
        removeFish(world, 'a');
        expect(world.fish.map((fish) => fish.id)).toEqual(['b']);
        expect(world.held).toBeUndefined();
    });
});

/** Steps the world one STEP at a time for `seconds`, and gives how far the fish moved across and down at each step. */
function strokes(world: World, fish: { x: number; y: number }, seconds: number): { across: number; down: number }[] {
    const moves = [];
    for (let t = 0; t < seconds - 1e-9; t += STEP) {
        const { x, y } = fish;
        advance(world, STEP);
        moves.push({ across: Math.abs(fish.x - x), down: Math.abs(fish.y - y) });
    }
    return moves;
}

/** A fish in the middle of the tank, cruising, in a world of its own. */
function cruising(): { world: World; fish: ReturnType<typeof addFish> } {
    const world = createWorld(1, TANK);
    const fish = addFish(world, { id: 'a', width: 80, height: 18, count: 8, depth: 1 });
    fish.x = 700;
    return { world, fish };
}

/** How far a fish's body wave moves on at each step, in radians, for `seconds`. */
function beats(world: World, fish: { beat: number }, seconds: number): number[] {
    const moves = [];
    for (let t = 0; t < seconds - 1e-9; t += STEP) {
        const { beat } = fish;
        advance(world, STEP);
        moves.push(fish.beat - beat);
    }
    return moves;
}

describe("a fish's body", () => {
    it('beats steadily at cruise, one beat in about 0.9 seconds', () => {
        const { world, fish } = cruising();
        const beaten = beats(world, fish, 0.9).reduce((sum, move) => sum + move, 0);
        expect(beaten).toBeCloseTo(2 * Math.PI, 1);
    });

    it('beats out of step with the other fish', () => {
        const world = createWorld(1, TANK);
        const beatsAt = ['a', 'b', 'c'].map(
            (id) => addFish(world, { id, width: 80, height: 18, count: 8, depth: 1 }).beat
        );
        expect(new Set(beatsAt).size).toBe(3);
    });

    it('held, slows down with the fish to a gentle beat, and never quite stops', () => {
        const { world, fish } = cruising();
        const [cruise = 0] = beats(world, fish, STEP);
        hold(world, 'a');
        const braking = beats(world, fish, 0.5);
        for (let i = 1; i < braking.length; i++) expect(braking[i]).toBeLessThanOrEqual(braking[i - 1] ?? 0);
        const [still = 0] = beats(world, fish, STEP);
        expect(still).toBeGreaterThan(0);
        expect(still).toBeLessThan(cruise / 2);
    });

    it('darting off from a tap, beats faster: 1.7 times its cruise at most, easing back to it', () => {
        const { world, fish } = cruising();
        const [cruise = 0] = beats(world, fish, STEP);
        tap(world, fish.x + fish.width / 2, fish.y);
        const darting = beats(world, fish, 1.5);
        expect(Math.max(...darting)).toBeCloseTo(cruise * 1.7, 9);
        expect(darting.at(-1)).toBeLessThan(cruise * 1.2);
    });
});

describe('a held fish', () => {
    it('brakes to a stop in under half a second, slowing at every step, and stays there', () => {
        const { world, fish } = cruising();
        hold(world, 'a');
        const braking = strokes(world, fish, 0.5).map(({ across }) => across);
        // Not at once: it glides on a little
        expect(braking[0]).toBeGreaterThan(0);
        for (let i = 1; i < braking.length; i++) expect(braking[i]).toBeLessThanOrEqual(braking[i - 1] ?? 0);
        expect(braking.at(-1)).toBe(0);
        const { x } = fish;
        strokes(world, fish, 2);
        expect(fish.x).toBe(x);
    });

    it('floats a few pixels about the height it was caught at, so a mouse kept still stays on it', () => {
        // Caught at every point of its bob: rising, falling, at the top, at the bottom
        for (const free of [0, 1.7, 3.5, 5.2, 7, 8.7, 10.5, 12.2]) {
            const { world, fish } = cruising();
            fish.bob = 14;
            advance(world, free);
            hold(world, 'a');
            const caught = fish.y;
            const heights: number[] = [];
            for (let t = 0; t < 15; t += STEP) {
                advance(world, STEP);
                heights.push(fish.y);
            }
            // A mouse finds a fish 6 px above and below its text (.fish::before in tank.css), braking included
            for (const y of heights) expect(Math.abs(y - caught)).toBeLessThanOrEqual(6);
            expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(1);
        }
    });

    it('let go half way through braking, speeds up again from where it was, with no jolt', () => {
        const { world, fish } = cruising();
        hold(world, 'a');
        const braking = strokes(world, fish, 0.2);
        release(world, 'a');
        const starting = strokes(world, fish, 1);
        expect(starting[0]?.across).toBeCloseTo(braking.at(-1)?.across ?? 0, 1);
        for (let i = 1; i < starting.length; i++)
            expect(starting[i]?.across).toBeGreaterThanOrEqual(starting[i - 1]?.across ?? 0);
        for (const { down } of [...braking, ...starting]) expect(down).toBeLessThanOrEqual(1);
    });

    it('brakes to a stop even while it darts off from a tap', () => {
        const { world, fish } = cruising();
        tap(world, fish.x + fish.width / 2, fish.y);
        hold(world, 'a');
        strokes(world, fish, 0.5);
        const { x } = fish;
        strokes(world, fish, 1);
        expect(fish.x).toBe(x);
    });

    it('swims off once released, speeding up step by step to its cruise in under a second', () => {
        const { world, fish } = cruising();
        hold(world, 'a');
        strokes(world, fish, 1);
        release(world, 'a');
        const starting = strokes(world, fish, 0.7).map(({ across }) => across);
        expect(starting[0]).toBeLessThan(fish.speed * STEP * 0.1);
        for (let i = 1; i < starting.length; i++) expect(starting[i]).toBeGreaterThanOrEqual(starting[i - 1] ?? 0);
        expect(starting.at(-1)).toBeCloseTo(fish.speed * STEP, 9);
    });

    it('never jumps up or down, held or let go', () => {
        const { world, fish } = cruising();
        strokes(world, fish, 0.3);
        hold(world, 'a');
        const held = strokes(world, fish, 3);
        release(world, 'a');
        const after = strokes(world, fish, 1);
        // Bobbing moves it a fraction of a pixel a step; a jump, to where its bob would be had it never stopped, many
        for (const { down } of [...held, ...after]) expect(down).toBeLessThanOrEqual(1);
    });

    it('does not turn round while it is held, even at a wall', () => {
        const { world, fish } = cruising();
        fish.x = TANK.right - fish.width;
        fish.facing = 'right';
        hold(world, 'a');
        strokes(world, fish, 3);
        expect([fish.turn, fish.facing]).toEqual([undefined, 'right']);
    });

    it('is one at a time: holding another fish lets the first go', () => {
        const world = createWorld(1, TANK);
        const first = addFish(world, { id: 'a', width: 80, height: 18, count: 8, depth: 1 });
        first.x = 700;
        addFish(world, { id: 'b', width: 80, height: 18, count: 8, depth: 1 });
        hold(world, 'a');
        hold(world, 'b');
        const { x } = first;
        advance(world, 0.2);
        expect(first.x).not.toBe(x);
        expect(world.held).toBe('b');
        // A late release of the first one (its pointer left after the second was held) keeps the second held
        release(world, 'a');
        expect(world.held).toBe('b');
    });
});

describe('a resized tank', () => {
    it('keeps every fish inside, and in the same place relative to the walls', () => {
        const world = createWorld(5, TANK);
        const middle = addFish(world, { id: 'middle', width: 90, height: 18, count: 8, depth: 1 });
        for (let i = 0; i < 7; i++) addFish(world, { id: `f${i}`, width: 90, height: 18, count: 8, depth: 1 });
        middle.x = (TANK.left + TANK.right - middle.width) / 2;
        hold(world, middle.id);
        const phone: Tank = { left: 10, right: 380, top: 150, bottom: 600, surface: 20 };
        resize(world, phone);
        for (const fish of world.fish) {
            expect(fish.x).toBeGreaterThanOrEqual(phone.left);
            expect(fish.x + fish.width).toBeLessThanOrEqual(phone.right);
            expect(fish.y).toBeGreaterThanOrEqual(phone.top);
            expect(fish.y).toBeLessThanOrEqual(phone.bottom);
        }
        expect(middle.x).toBeCloseTo((phone.left + phone.right - middle.width) / 2, 6);
    });

    it('narrower than a fish, keeps it at the left wall, still', () => {
        const world = createWorld(5, TANK);
        const fish = addFish(world, { id: 'a', width: 90, height: 18, count: 8, depth: 1 });
        resize(world, { left: 10, right: 60, top: 150, bottom: 160, surface: 20 });
        run(world, 5);
        expect(fish.x).toBe(10);
        expect(Number.isFinite(fish.y)).toBe(true);
    });
});

/** Runs the world `seconds` long, a frame at a time, calling `check` after each frame. */
function run(world: World, seconds: number, check: () => void = () => {}): void {
    for (let t = 0; t < seconds; t += STEP) {
        advance(world, STEP);
        check();
    }
}

/** A fish id whose personality turns round in `style`. */
function idWith(style: TurnStyle): string {
    let n = 0;
    while (personalityOf(`fish-${n}`).turn !== style) n += 1;
    return `fish-${n}`;
}

/** Where each character of a fish is drawn, from its head: its left edge across, its top down. */
function placesOf(fish: Swimmer): { x: number; y: number }[] {
    const characterWidth = fish.width / fish.count;
    const way = fish.facing === 'right' ? 1 : -1;
    const head = fish.facing === 'right' ? fish.x + fish.width - characterWidth : fish.x;
    return Array.from({ length: fish.count }, (_unused, fromHead) => {
        const pose = fish.turn ? poseOf(fish.turn, fromHead, fish.turning) : { dx: 0, dy: 0 };
        return { x: head + way * (pose.dx - fromHead * characterWidth), y: fish.y + pose.dy };
    });
}

/** A fish of this turn's personality in a world of its own, swimming to a wall from open water: the right one, or
 * the left one if it faces left. */
function atWall(style: TurnStyle, facing: Swimmer['facing'] = 'right'): { world: World; fish: Swimmer } {
    const world = createWorld(1, TANK);
    const fish = addFish(world, { id: idWith(style), width: 80, height: 18, count: 8, depth: 2 });
    world.random = seeded(3);
    fish.x = facing === 'right' ? TANK.right - fish.width - 150 : TANK.left + 150;
    fish.facing = facing;
    return { world, fish };
}

/** Runs the world until the fish is `seconds` into a turn, at most 10 seconds. */
function intoTurn(world: World, fish: Swimmer, seconds: number): void {
    for (let t = 0; t < 10 && !(fish.turn && fish.turning >= seconds); t += STEP) advance(world, STEP);
    expect(fish.turn).toBeDefined();
}

/** Runs the world until the fish has turned round and swims on, at most 10 seconds; `check` after every step. */
function untilTurned(world: World, fish: Swimmer, check: () => void = () => {}): void {
    const facing = fish.facing;
    for (let t = 0; t < 10 && (fish.facing === facing || fish.turn); t += STEP) {
        advance(world, STEP);
        check();
    }
    expect(fish.facing).not.toBe(facing);
}

describe('a half-turn', () => {
    it("is the turn of the fish's personality, drawn anew each time", () => {
        for (const style of TURN_STYLES) {
            const { world, fish } = atWall(style);
            untilTurned(world, fish, () => fish.turn && expect(fish.turn.style, style).toBe(style));
        }
        const { world, fish } = atWall('ribbon');
        const drawn: unknown[] = [];
        for (let k = 0; k < 2; k++) {
            fish.x = fish.facing === 'right' ? TANK.right - fish.width - 150 : TANK.left + 150;
            untilTurned(world, fish, () => fish.turn && !drawn.includes(fish.turn) && drawn.push(fish.turn));
        }
        expect(drawn).toHaveLength(2);
        expect(drawn[1]).not.toEqual(drawn[0]);
    });

    // Either wall; darting off from a tap, so it coasts on further; or caught by the wall already (a launch there)
    const ways = {
        right: () => {},
        left: () => {},
        dashing: (fish: Swimmer) => {
            fish.x = TANK.right - fish.width - 60;
            fish.dash = 1.5;
        },
        caught: (fish: Swimmer) => {
            fish.x = TANK.right - fish.width;
        }
    } as const;

    it.each(Object.keys(ways))('draws no character past a wall, swimming %s, and moves none by a jump', (way) => {
        for (const style of TURN_STYLES) {
            const { world, fish } = atWall(style, way === 'left' ? 'left' : 'right');
            ways[way as keyof typeof ways](fish);
            const characterWidth = fish.width / fish.count;
            let before = placesOf(fish);
            untilTurned(world, fish, () => {
                const places = placesOf(fish);
                for (const { x } of places) {
                    expect(x, style).toBeGreaterThanOrEqual(TANK.left - 1e-6);
                    expect(x + characterWidth, style).toBeLessThanOrEqual(TANK.right + 1e-6);
                }
                // Sorted, so a character shown at another's place (a scramble, a snap) counts as no move
                const xs = (all: typeof places) => all.map(({ x }) => x).toSorted((a, b) => a - b);
                const ys = (all: typeof places) => all.map(({ y }) => y).toSorted((a, b) => a - b);
                xs(places).forEach((x, at) =>
                    expect(Math.abs(x - xs(before)[at]!), style).toBeLessThan(2 * characterWidth)
                );
                ys(places).forEach((y, at) => expect(Math.abs(y - ys(before)[at]!), style).toBeLessThan(fish.height));
                before = places;
            });
        }
    });

    it('takes a U the way there is room for, and the fish keeps the line it ends on', () => {
        const world = createWorld(1, TANK);
        const fish = addFish(world, { id: idWith('u'), width: 80, height: 18, count: 8, depth: 2 });
        fish.lane = 0;
        resize(world, TANK);
        fish.x = TANK.right - fish.width - 150;
        fish.facing = 'right';
        const line = fish.line;
        untilTurned(world, fish, () => {
            for (const { y } of placesOf(fish)) expect(y).toBeGreaterThanOrEqual(TANK.top - 1e-6);
        });
        expect(fish.line).toBeGreaterThan(line + fish.height);
        expect(fish.lane).toBeGreaterThan(0);
    });

    it('waits where it is while the fish is held, and goes on once let go; a snap or a scramble ends at once', () => {
        const { world, fish } = atWall('ribbon');
        intoTurn(world, fish, 0.5);
        const { turning } = fish;
        hold(world, fish.id);
        run(world, 2);
        expect([fish.turning, fish.facing]).toEqual([turning, 'right']);
        release(world, fish.id);
        untilTurned(world, fish);
        for (const style of ['snap', 'scramble'] as const) {
            const quick = atWall(style);
            intoTurn(quick.world, quick.fish, 0.3);
            hold(quick.world, quick.fish.id);
            expect([quick.fish.turn, quick.fish.facing], style).toEqual([undefined, 'left']);
        }
    });

    it('ends at once, every fish turned round where its turn ends, when the tank is held still', () => {
        const { world, fish } = atWall('leap');
        intoTurn(world, fish, 0.3);
        const turn = fish.turn!;
        const ending = placesOf({ ...fish, turning: turn.seconds });
        endTurns(world);
        expect([fish.turn, fish.facing]).toEqual([undefined, 'left']);
        expect(
            placesOf(fish)
                .map(({ x }) => x)
                .toSorted((a, b) => a - b)
        ).toEqual(ending.map(({ x }) => x).toSorted((a, b) => a - b));
    });

    it('wanders round only where the turn has room behind the fish', () => {
        const world = createWorld(1, TANK);
        const fish = addFish(world, { id: idWith('leap'), width: 80, height: 18, count: 8, depth: 1 });
        // Every step it would wander round, if it could
        world.random = () => 0;
        fish.facing = 'right';
        fish.x = TANK.left + 10;
        advance(world, STEP);
        expect(fish.turn).toBeUndefined();
        fish.x = 700;
        advance(world, STEP);
        expect(fish.turn).toBeDefined();
    });

    it("gives the box its characters take, the line's box as it cruises, for the card to keep clear of", () => {
        const { world, fish } = atWall('leap');
        expect(lineBox(fish)).toEqual({ left: fish.x, top: fish.y, width: fish.width, height: fish.height });
        intoTurn(world, fish, 0.6);
        const box = lineBox(fish);
        const characterWidth = fish.width / fish.count;
        expect(box.width).toBeGreaterThan(fish.width);
        for (const { x, y } of placesOf(fish)) {
            expect(x).toBeGreaterThanOrEqual(box.left - 1e-6);
            expect(x + characterWidth).toBeLessThanOrEqual(box.left + box.width + 1e-6);
            expect(y).toBeGreaterThanOrEqual(box.top - 1e-6);
            expect(y + fish.height).toBeLessThanOrEqual(box.top + box.height + 1e-6);
        }
    });

    it('swims off again from rest, and a tap gives up a turn under way where it is: the fish darts away at once', () => {
        const { world, fish } = atWall('pivot');
        untilTurned(world, fish);
        const first = strokes(world, fish, STEP)[0]!.across;
        expect(first).toBeLessThan(fish.speed * STEP * 0.1);
        for (const style of TURN_STYLES) {
            const again = atWall(style);
            intoTurn(again.world, again.fish, 0.3);
            const { x } = again.fish;
            tap(again.world, x + 120, again.fish.y);
            expect([again.fish.turn, again.fish.facing, again.fish.x], style).toEqual([undefined, 'left', x]);
            const darted = strokes(again.world, again.fish, 5 * STEP).reduce((sum, { across }) => sum + across, 0);
            expect(darted, style).toBeGreaterThan(2 * 5 * again.fish.speed * STEP);
        }
    });

    it('gives up a turn drawn for another size when the fish takes a new one, and keeps one drawn for its own', () => {
        const { world, fish } = atWall('ribbon');
        intoTurn(world, fish, 0.3);
        resize(world, TANK);
        expect(fish.turn).toBeDefined();
        Object.assign(fish, { width: 64, height: 14 });
        resize(world, TANK);
        expect([fish.turn, fish.facing]).toEqual([undefined, 'right']);
    });

    it('swims on between its turns in a tank too narrow for them, instead of turning on the spot', () => {
        for (const style of TURN_STYLES) {
            const narrow = { ...TANK, right: TANK.left + 80 + 40 };
            const world = createWorld(1, narrow);
            const fish = addFish(world, { id: idWith(style), width: 80, height: 18, count: 8, depth: 2 });
            world.random = seeded(5);
            // When its last turn ended, and how many began after one
            let ended: number | undefined;
            let turned = false;
            let turns = 0;
            run(world, 30, () => {
                if (fish.turn && !turned && ended !== undefined) {
                    expect(world.t - ended, style).toBeGreaterThan(0.5);
                    turns += 1;
                }
                if (!fish.turn && turned) ended = world.t;
                turned = fish.turn !== undefined;
                for (const { x } of placesOf(fish)) {
                    expect(x, style).toBeGreaterThanOrEqual(narrow.left - 1e-6);
                    expect(x + fish.width / fish.count, style).toBeLessThanOrEqual(narrow.right + 1e-6);
                }
            });
            expect(turns, style).toBeGreaterThan(2);
        }
    });
});

describe('bubbles', () => {
    it('grow as they rise, and pop at the surface', () => {
        const world = createWorld(1, TANK);
        setVents(world, [{ x: 300, y: 650 }]);
        const glyphs: string[] = [];
        let first: Bubble | undefined;
        run(world, 30, () => {
            first ??= world.bubbles[0];
            if (first && world.bubbles.includes(first) && glyphs.at(-1) !== first.glyph) glyphs.push(first.glyph);
        });
        expect(glyphs.join('')).toBe(first!.looks);
        expect(world.bubbles).not.toContain(first);
    });

    it('each draw their looks: round things growing a step or two at a time, then a star', () => {
        const random = seeded(3);
        const looks = Array.from({ length: 200 }, () => bubbleLooks(random));
        const round = Array.from(GLYPHS.round);
        for (const look of looks) {
            const sizes = Array.from(look.slice(0, 4), (ch) => round.indexOf(ch));
            expect(sizes[0]).toBeLessThan(3);
            for (let i = 1; i < 4; i++) expect(sizes[i]! - sizes[i - 1]!).toBeOneOf([1, 2]);
            expect(GLYPHS.star).toContain(look[4]);
        }
        expect(new Set(looks).size).toBeGreaterThan(30);
    });

    it.each([
        [0.115, '.'],
        [0.125, '°']
    ])('show a bubble risen %s of the way as %s: the dot ends a little past a tenth', (risen, glyph) => {
        const world = createWorld(1, TANK);
        // No rise of its own: it stays where it is, 450 px under the surface at the start, `risen` of the way up
        world.bubbles.push({
            id: 1,
            x: 300,
            y: 480 - risen * 450,
            glyph: '.',
            looks: '.°oO*',
            glow: 0.5,
            marked: false,
            from: 480,
            life: 0,
            rise: 0,
            phase: 0,
            popping: undefined
        });
        run(world, STEP);
        expect(world.bubbles[0]?.glyph).toBe(glyph);
    });

    it("pop at the foot of the bar's controls where they rise beneath them, at the surface elsewhere", () => {
        const world = createWorld(1, { ...TANK, bar: { left: 200, right: 400, bottom: 70 } });
        setVents(world, [
            { x: 300, y: 650 },
            { x: 800, y: 650 }
        ]);
        const popped = new Map<number, { x: number; y: number }>();
        run(world, 30, () => {
            for (const { id, x, y, popping } of world.bubbles)
                if (popping !== undefined && !popped.has(id)) popped.set(id, { x, y });
        });
        const under = [...popped.values()].filter(({ x }) => x < 500);
        const open = [...popped.values()].filter(({ x }) => x >= 500);
        expect(under.length).toBeGreaterThan(0);
        expect(open.length).toBeGreaterThan(0);
        for (const { y } of under) {
            expect(y).toBeGreaterThan(60);
            expect(y).toBeLessThanOrEqual(70);
        }
        for (const { y } of open) expect(y).toBeLessThanOrEqual(30);
    });

    it('come from middle and near fish, never from far ones', () => {
        const far = createWorld(1, TANK);
        for (let i = 0; i < 6; i++) addFish(far, { id: `f${i}`, width: 80, height: 18, count: 8, depth: 0 });
        run(far, 60);
        expect(far.bubbles).toEqual([]);

        const near = createWorld(1, TANK);
        for (let i = 0; i < 6; i++)
            addFish(near, { id: `f${i}`, width: 80, height: 18, count: 8, depth: (1 + (i % 2)) as Depth });
        let seen = 0;
        run(near, 60, () => (seen = Math.max(seen, near.bubbles.length)));
        expect(seen).toBeGreaterThan(0);
    });

    it('are 30 at most, and the newest fish always finds room for its own', () => {
        const world = createWorld(1, TANK);
        setVents(
            world,
            Array.from({ length: 20 }, (_, i) => ({ x: 60 + i * 60, y: 650 }))
        );
        for (let i = 0; i < 20; i++) addFish(world, { id: `f${i}`, width: 80, height: 18, count: 8, depth: 2 });
        addFish(world, { id: 'newest', width: 80, height: 18, count: 8, depth: 1, marked: true });
        // Marked bubbles that came in while the tank was too full for an ordinary one (20)
        let squeezedIn = 0;
        let before = 0;
        run(world, 60, () => {
            expect(world.bubbles.length).toBeLessThanOrEqual(30);
            if (before >= 20)
                squeezedIn += world.bubbles.filter((bubble) => bubble.marked && bubble.life <= STEP).length;
            before = world.bubbles.length;
        });
        expect(squeezedIn).toBeGreaterThan(0);
    });
});

describe('the water', () => {
    it('keeps the last 8 ripples, each for 3.5 seconds', () => {
        const world = createWorld(1, TANK);
        for (let i = 0; i < 10; i++) ripple(world, i * 50, 300);
        expect(world.ripples.map((ring) => ring.x)).toEqual([100, 150, 200, 250, 300, 350, 400, 450]);
        run(world, 3.4);
        expect(world.ripples).toHaveLength(8);
        run(world, 0.2);
        expect(world.ripples).toEqual([]);
    });

    it('startles the fish near a tap: they dart away from it, while a fish far off swims on', () => {
        const world = createWorld(1, TANK);
        const toward = addFish(world, { id: 'toward', width: 80, height: 18, count: 8, depth: 1 });
        const away = addFish(world, { id: 'away', width: 80, height: 18, count: 8, depth: 1 });
        const far = addFish(world, { id: 'far', width: 80, height: 18, count: 8, depth: 1 });
        for (const [fish, x] of [
            [toward, 600],
            [away, 800],
            [far, 1200]
        ] as const) {
            fish.x = x;
            fish.facing = 'right';
        }
        far.line = away.line = toward.line;
        run(world, STEP);
        tap(world, 720, toward.y);
        const [towardX, awayX, farX] = [toward.x, away.x, far.x];
        run(world, 1);
        expect(toward.facing).toBe('left');
        expect(towardX - toward.x).toBeGreaterThan(toward.speed);
        expect(away.facing).toBe('right');
        expect(away.x - awayX).toBeGreaterThan(away.speed * 1.5);
        expect(far.x - farX).toBeCloseTo(far.speed, 6);
        expect(world.ripples).toHaveLength(1);
    });
});

/** A fish facing right in the open, tapped just behind it, that never turns of its own accord. */
function startled() {
    const world = createWorld(1, TANK);
    world.random = () => 0.99;
    const fish = addFish(world, { id: 'dasher', width: 80, height: 18, count: 8, depth: 1 });
    fish.x = 300;
    fish.facing = 'right';
    tap(world, fish.x + 40 - 60, fish.y);
    return { world, fish };
}

describe('a dash', () => {
    it('starts at 3.5 times the fish speed: 1 + 2.5 at the first step', () => {
        const { world, fish } = startled();
        run(world, STEP);
        expect(fish.x - 300).toBeCloseTo(fish.speed * STEP * 3.5, 9);
    });

    it('lasts 1.5 seconds, slowing steadily: 203.75 steps of cruise in all, then the fish cruises on', () => {
        // Over 90 steps the pace falls from 3.5 to 1 + 2.5/90: 90 steps of cruise plus (2.5 / 1.5) * 68.25 more
        const { world, fish } = startled();
        for (let step = 0; step < 90; step++) advance(world, STEP);
        expect(world.t).toBeCloseTo(1.5, 9);
        expect(fish.x - 300).toBeCloseTo(fish.speed * STEP * 203.75, 6);
        const after = fish.x;
        run(world, STEP);
        expect(fish.x - after).toBeCloseTo(fish.speed * STEP, 9);
    });
});
