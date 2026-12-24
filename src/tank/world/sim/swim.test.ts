import { describe, expect, it } from 'vitest';
import { PLAIN_SWIM } from '../personality.ts';
import type { Swim } from '../personality.ts';
import { addFish } from './entering.ts';
import { PLAIN_APPETITE, TANK, cruising, plain, run, strokes } from './fixture.ts';
import { STEP } from './place.ts';
import { hold, release, tap } from './swim.ts';
import type { Depth, Swimmer, Tank, World } from './types.ts';
import { advance, createWorld, settleWorld } from './world.ts';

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
        // Each step's beat no more than the one before, but for the rounding of a difference of large numbers
        for (let i = 1; i < braking.length; i++) expect(braking[i]).toBeLessThanOrEqual((braking[i - 1] ?? 0) + 1e-12);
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
            // A mouse finds a fish 6 px above and below its text (.fish::before in src/styles/tank/creatures.css),
            // braking included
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

describe('the water', () => {
    it('startles the fish near a tap: they dart away from it, while a fish far off swims on', () => {
        const world = createWorld(1, TANK);
        const toward = addFish(world, {
            id: 'toward',
            personality: plain(),
            width: 80,
            height: 18,
            count: 8,
            depth: 1
        });
        const away = addFish(world, { id: 'away', personality: plain(), width: 80, height: 18, count: 8, depth: 1 });
        const far = addFish(world, { id: 'far', personality: plain(), width: 80, height: 18, count: 8, depth: 1 });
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
    const fish = addFish(world, { personality: plain(), id: 'dasher', width: 80, height: 18, count: 8, depth: 1 });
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

/** A fish of its own, facing right, that swims the plain way but for `ways`; in a tank as wide as it needs, so it
 * never turns, unless another is given. */
function swimmer(
    ways: Partial<Swim>,
    depth: Depth = 1,
    tank: Tank = { ...TANK, left: -1e7, right: 1e7 }
): { world: World; fish: Swimmer } {
    const world = createWorld(5, tank);
    const personality = { turn: 'u' as const, swim: { ...PLAIN_SWIM, ...ways }, appetite: PLAIN_APPETITE };
    const fish = addFish(world, { id: 'a', personality, width: 80, height: 18, count: 8, depth });
    fish.x = (tank.left + tank.right) / 2;
    fish.facing = 'right';
    return { world, fish };
}

/** What `read` gives of a fish after each step, for `seconds`: none while it turns round now and then, where it
 * coasts to a stop, nor where `read` gives no number. */
function trace(world: World, seconds: number, read: () => number): number[] {
    const seen: number[] = [];
    run(world, seconds, () => {
        const value = read();
        if (!world.fish[0]?.turn && Number.isFinite(value)) seen.push(value);
    });
    return seen;
}

/** A fish's pace once it is up to speed: none as it speeds up again after a turn. */
function cruisingPace(fish: Swimmer): number {
    return fish.going === 1 ? fish.pace : Number.NaN;
}

/** How many times a fish turns round in ten minutes, in a tank of the tests' size, when its habit is to turn of its
 * own accord once in `wander` seconds. */
function ownTurns(wander: number): number {
    const { world, fish } = swimmer({ habits: { wander, start: 0.6, dash: 1 } }, 1, TANK);
    let count = 0;
    run(world, 600, () => {
        if (fish.turn && fish.turning === 0) count++;
    });
    return count;
}

/** How far values spread: the highest less the lowest. */
function span(values: readonly number[]): number {
    return Math.max(...values) - Math.min(...values);
}

/** The largest change from one value to the next. */
function steepest(values: readonly number[]): number {
    return Math.max(...values.slice(1).map((value, i) => Math.abs(value - values[i]!)));
}

describe("a fish's own swim", () => {
    it('in strokes, bursts then glides, its pace rising and falling with no jolt', () => {
        const { world, fish } = swimmer({ gait: 'strokes' });
        const paces = trace(world, 20, () => cruisingPace(fish));
        expect(Math.max(...paces)).toBeGreaterThan(1.2);
        expect(Math.min(...paces)).toBeLessThan(0.45);
        expect(steepest(paces)).toBeLessThan(0.05);
    });

    it('with rests, now and then all but stops, then goes on', () => {
        const { world, fish } = swimmer({ gait: 'rests' });
        const paces = trace(world, 40, () => cruisingPace(fish));
        expect(Math.min(...paces)).toBeLessThan(0.2);
        expect(paces.at(-1)).toBeGreaterThan(0);
        expect(Math.max(...paces)).toBeCloseTo(1, 2);
    });

    it('in its mood, goes quicker and slower by up to its swing', () => {
        const { world, fish } = swimmer({ mood: { swing: 0.3, periods: [20, 45] } });
        const paces = trace(world, 120, () => cruisingPace(fish));
        expect(Math.max(...paces) - Math.min(...paces)).toBeGreaterThan(0.3);
        expect(Math.max(...paces)).toBeLessThanOrEqual(1.3 + 1e-9);
        expect(Math.min(...paces)).toBeGreaterThanOrEqual(0.7 - 1e-9);
    });

    it('in waves, rises and falls further than a level fish, as smoothly', () => {
        const waves = swimmer({
            path: { ...PLAIN_SWIM.path, style: 'waves', reach: 25, rate: 0.8, wobble: 0.3, kick: 2.7 }
        });
        const level = swimmer({});
        const waved = trace(waves.world, 30, () => waves.fish.y);
        expect(span(waved)).toBeGreaterThan(40);
        expect(span(trace(level.world, 30, () => level.fish.y))).toBeLessThanOrEqual(18 + 1e-9);
        expect(steepest(waved)).toBeLessThan(1);
    });

    it('roaming, goes to other heights about the one it likes, its line in the tank, with no jump', () => {
        const path = { ...PLAIN_SWIM.path, style: 'roams' as const, height: 0.2, climb: 0.1 };
        const { world, fish } = swimmer({ path });
        const lanes = trace(world, 120, () => fish.lane);
        const ys = trace(world, 60, () => fish.y);
        expect(span(lanes)).toBeGreaterThan(0.1);
        expect(Math.min(...lanes)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...lanes)).toBeLessThanOrEqual(0.5 + 1e-9);
        for (const y of ys) expect(y).toBeGreaterThanOrEqual(TANK.top);
        expect(steepest(ys)).toBeLessThan(3);
    });

    it('tilts its nose up as it climbs and down as it dives, never past its most, and levels out while held', () => {
        const tilt = { gain: 0.5, most: 12, ease: 4 };
        const path = { ...PLAIN_SWIM.path, style: 'waves' as const, reach: 30, rate: 1, wobble: 0, kick: 1 };
        const { world, fish } = swimmer({ tilt, path });
        const climbs: number[] = [];
        const pitches: number[] = [];
        run(world, 20, () => {
            pitches.push(fish.pitch);
            climbs.push(-Math.cos(world.t * path.rate + fish.phase));
        });
        // Up as the wave rises, down as it falls, a little behind as it eases in
        const agree = pitches.filter((pitch, i) => Math.abs(pitch) > 2 && Math.sign(pitch) === Math.sign(climbs[i]!));
        expect(agree.length).toBeGreaterThan(pitches.filter((pitch) => Math.abs(pitch) > 2).length * 0.8);
        expect(Math.max(...pitches.map(Math.abs))).toBeLessThanOrEqual(12);
        expect(Math.max(...pitches)).toBeGreaterThan(5);
        hold(world, 'a');
        run(world, 2);
        expect(Math.abs(fish.pitch)).toBeLessThan(0.5);
    });

    it('now and then sprints, pauses and hops, a hop staying in the tank', () => {
        const { world, fish } = swimmer({ moves: { kinds: ['sprint', 'pause', 'hop'], every: 4 } });
        const paces: number[] = [];
        const lifts: number[] = [];
        run(world, 120, () => {
            paces.push(fish.pace);
            lifts.push(fish.lift);
            expect(fish.y).toBeGreaterThanOrEqual(TANK.top);
        });
        expect(Math.max(...paces)).toBeGreaterThan(1.5);
        expect(Math.min(...paces)).toBeLessThan(0.1);
        expect(Math.max(...lifts)).toBeGreaterThan(fish.height * 0.5);
        expect(steepest(lifts)).toBeLessThan(2);
    });

    it('roaming at the top of the tank, hops no higher than the tank', () => {
        const path = { ...PLAIN_SWIM.path, style: 'roams' as const, height: 0, climb: 0.1 };
        const { world, fish } = swimmer({ path, moves: { kinds: ['hop'], every: 2 } }, 1, TANK);
        const tops = trace(world, 120, () => fish.y);
        expect(Math.min(...tops)).toBeGreaterThanOrEqual(TANK.top);
    });

    it('now and then blows a few bubbles at once, but not from the far plane', () => {
        const moves = { kinds: ['bubbles' as const], every: 3 };
        const near = swimmer({ moves });
        const most = Math.max(...trace(near.world, 30, () => near.world.bubbles.length));
        expect(most).toBeGreaterThanOrEqual(2);
        const far = swimmer({ moves }, 0);
        expect(Math.max(...trace(far.world, 30, () => far.world.bubbles.length))).toBe(0);
    });

    it('held, neither roams nor starts a move, and floats where it was caught', () => {
        const path = { ...PLAIN_SWIM.path, style: 'roams' as const, climb: 0.1 };
        const { world, fish } = swimmer({ path, moves: { kinds: ['hop', 'sprint'], every: 2 } });
        run(world, 1);
        hold(world, 'a');
        run(world, 2);
        const { line } = fish;
        const lifts = trace(world, 30, () => fish.lift);
        expect(fish.line).toBe(line);
        expect(Math.max(...lifts)).toBe(0);
    });

    it('held mid-hop, sinks back as it brakes, so it stays under a mouse kept still', () => {
        const { world, fish } = swimmer({ moves: { kinds: ['hop'], every: 1 } });
        run(world, 30, () => fish.move.now?.kind !== 'hop' || fish.lift > 0);
        while (!(fish.move.now?.kind === 'hop' && fish.move.now.left < fish.move.now.took * 0.8)) run(world, STEP);
        const caught = fish.y;
        hold(world, 'a');
        const ys = trace(world, 2, () => fish.y);
        expect(caught - Math.min(...ys)).toBeLessThan(fish.height * 0.3);
    });

    it('darts off a tap at full pace, from a glide, a rest or a pause alike', () => {
        for (const ways of [
            { gait: 'strokes' },
            { gait: 'rests' },
            { moves: { kinds: ['pause'], every: 1 } }
        ] as const) {
            const { world, fish } = swimmer(ways);
            run(world, 30, () => {});
            while (fish.pace > 0.35 || fish.turn) run(world, STEP);
            tap(world, fish.x - 20, fish.y);
            run(world, STEP);
            expect(fish.pace, JSON.stringify(ways)).toBeGreaterThan(2);
        }
    });

    it('speeds up from rest in its own time, and darts off as hard as it does', () => {
        const quick = swimmer({ habits: { wander: 40, start: 0.3, dash: 1.2 } });
        const slow = swimmer({ habits: { wander: 40, start: 1.1, dash: 0.8 } });
        for (const { world, fish } of [quick, slow]) {
            fish.going = 0;
            run(world, 0.31);
        }
        expect(quick.fish.going).toBe(1);
        expect(slow.fish.going).toBeLessThan(0.35);
        for (const { world, fish } of [quick, slow]) {
            tap(world, fish.x - 20, fish.y);
            run(world, STEP);
        }
        // Its dash on top of how far it has sped up
        expect(quick.fish.pace / quick.fish.going).toBeCloseTo(1 + 2.5 * 1.2, 1);
        expect(slow.fish.pace / slow.fish.going).toBeCloseTo(1 + 2.5 * 0.8, 1);
    });

    it('turns round of its own accord as often as its habit says', () => {
        expect(ownTurns(15)).toBeGreaterThan(ownTurns(200) * 1.5);
    });

    it('under the pause, levels out at once, its tilt gone with its turn', () => {
        const path = { ...PLAIN_SWIM.path, style: 'waves' as const, reach: 30, rate: 1 };
        const { world, fish } = swimmer({ path, tilt: { gain: 0.5, most: 12, ease: 4 } });
        while (Math.abs(fish.pitch) < 3) run(world, STEP);
        settleWorld(world);
        expect(fish.pitch).toBe(0);
    });

    it('swims in no jump whatever its personality, in a crowded tank', () => {
        const world = createWorld(11, TANK);
        for (let i = 0; i < 24; i++)
            addFish(world, { id: `fish-${i}`, width: 60 + i * 4, height: 18, count: 8, depth: (i % 3) as Depth });
        // A turn moves the characters on its own, and ends on the line it puts the fish on: those steps aside
        const last = new Map(world.fish.map((fish) => [fish.id, { y: fish.y, turning: false }]));
        const jumps: string[] = [];
        for (let i = 0; i < 6000; i++) {
            advance(world, STEP);
            for (const fish of world.fish) {
                const before = last.get(fish.id)!;
                if (!fish.turn && !before.turning && Math.abs(fish.y - before.y) > 3)
                    jumps.push(`${fish.id}, step ${i}`);
                last.set(fish.id, { y: fish.y, turning: fish.turn !== undefined });
            }
        }
        expect(jumps).toEqual([]);
    });
});
