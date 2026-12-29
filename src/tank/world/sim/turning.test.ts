import { describe, expect, it } from 'vitest';
import { seeded } from '../chance.ts';
import { TURN_STYLES, poseOf } from '../turns.ts';
import type { TurnStyle } from '../turns.ts';
import { addFish } from './entering.ts';
import { TANK, plain, run, strokes } from './fixture.ts';
import { STEP } from './place.ts';
import { tap } from './frights.ts';
import { hold, release } from './swim.ts';
import { lineBox } from './turning.ts';
import type { Swimmer, World } from './types.ts';
import { advance, createWorld, resize, settleWorld } from './world.ts';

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
    const fish = addFish(world, { id: 'a', personality: plain(style), width: 80, height: 18, count: 8, depth: 2 });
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

    it("is of a style drawn anew each time for the owner's fish, and stays in the tank whichever comes", () => {
        const world = createWorld(5, TANK);
        const size = { width: 108, height: 18, count: 9, head: 3, depth: 2 } as const;
        const fish = addFish(world, { ...size, id: 'owner', personality: { ...plain(), turn: undefined } });
        // Each turn at the right wall, or at the left one; a snap may stand in for one with no room
        const styles: string[] = [];
        for (let k = 0; k < 60; k++) {
            fish.x = fish.facing === 'right' ? TANK.right - fish.width - 150 : TANK.left + 150;
            const next = fish.style;
            let turned: string | undefined;
            untilTurned(world, fish, () => {
                turned ??= fish.turn?.style;
                const { left, width } = lineBox(fish);
                // As it comes round nearer, a character is wider by a pixel or so
                expect(left).toBeGreaterThan(TANK.left - 2);
                expect(left + width).toBeLessThan(TANK.right + 2);
            });
            expect([next, 'snap']).toContain(turned);
            styles.push(turned!);
        }
        expect(new Set(styles)).toEqual(new Set(TURN_STYLES));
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

    it('turns the head of a fish in one piece, as many characters as it is said to be', () => {
        const world = createWorld(1, TANK);
        const size = { width: 90, height: 18, count: 9, depth: 2 } as const;
        const fish = addFish(world, { id: 'a', personality: plain('u'), ...size, head: 3 });
        fish.x = TANK.right - fish.width - 150;
        fish.facing = 'right';
        intoTurn(world, fish, 0.2);
        expect(fish.turn!.head).toBe(3);
        const [nose, eye, neck] = [0, 1, 2].map((fromHead) => poseOf(fish.turn!, fromHead, fish.turning));
        expect([nose!.dy, eye!.dy, nose!.scaleX]).toEqual([neck!.dy, neck!.dy, neck!.scaleX]);
    });

    it('takes a U the way there is room for, and the fish keeps the line it ends on', () => {
        const world = createWorld(1, TANK);
        const fish = addFish(world, { id: 'a', personality: plain('u'), width: 80, height: 18, count: 8, depth: 2 });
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
        settleWorld(world);
        expect([fish.turn, fish.facing]).toEqual([undefined, 'left']);
        expect(
            placesOf(fish)
                .map(({ x }) => x)
                .toSorted((a, b) => a - b)
        ).toEqual(ending.map(({ x }) => x).toSorted((a, b) => a - b));
    });

    it('wanders round only where the turn has room behind the fish', () => {
        const world = createWorld(1, TANK);
        const fish = addFish(world, { id: 'a', personality: plain('leap'), width: 80, height: 18, count: 8, depth: 1 });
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

    // One case a style, so no case runs near the time limit
    it.each(TURN_STYLES)(
        'swims on between its turns in a tank too narrow for them, instead of turning on the spot (%s)',
        (style) => {
            const narrow = { ...TANK, right: TANK.left + 80 + 40 };
            const world = createWorld(1, narrow);
            const fish = addFish(world, {
                id: 'a',
                personality: plain(style),
                width: 80,
                height: 18,
                count: 8,
                depth: 2
            });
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
    );
});
