// A creature's way through the tank and what it does when touched (src/tank/passers/crossing.ts, habits.ts).
import { describe, expect, it } from 'vitest';
import { seeded } from '../world/chance.ts';
import { startCrossing } from './crossing.ts';
import type { Crossing, Waters } from './crossing.ts';
import { PHONE, WIDE, share } from './fixture.ts';
import { HABITS, KINDS } from './habits.ts';
import type { Habit, Kind, Reaction } from './habits.ts';
import { TURN } from './parts.ts';

const SEEDS = Array.from({ length: 60 }, (_, seed) => (seed + 1) * 7919);
const STEP = 1 / 20;
/** What one leaves on its way, counted. */
const nothingLeft = () => ({ bubbles: 0, ink: 0, dyes: 0 });
const trailOf = (left: ReturnType<typeof nothingLeft>) => ({
    bubble: () => left.bubbles++,
    ink: () => left.ink++,
    dye: () => left.dyes++
});
/** The visitor's finger, far off. */
const AFAR = { x: 0, y: 0 };

interface Seen {
    x: number;
    y: number;
    facing: number;
    speed: number;
}
/** Sends one through, and what is seen of it at each step; touched each time this many seconds have gone by. */
function send(habit: Habit, seed: number, room: Waters, touchedEvery = 0) {
    const left = nothingLeft();
    const crossing = startCrossing(habit, seeded(seed), room, trailOf(left));
    const seen: Seen[] = [{ x: crossing.x, y: crossing.y, facing: crossing.moment.facing, speed: 0 }];
    // Ten minutes at the very most
    for (let step = 1; !crossing.isOver && step < 600 / STEP; step++) {
        const { x, y } = crossing;
        crossing.step(STEP, room);
        if (touchedEvery && step % Math.round(touchedEvery / STEP) === 0) crossing.touch({ x: x + 5, y });
        const { facing, ...moment } = crossing.moment;
        if (![crossing.x, crossing.y, facing, crossing.glow, ...Object.values(moment)].every(Number.isFinite))
            throw new Error(`${seed}: not a number after ${step} steps`);
        seen.push({
            x: crossing.x,
            y: crossing.y,
            facing,
            speed: Math.hypot(crossing.x - x, crossing.y - y) / STEP
        });
    }
    return { crossing, seen, left };
}
const isIn = ({ x, y }: { x: number; y: number }, { width, height }: Waters) =>
    x > 0 && x < width && y > 0 && y < height;
/** Whether it left by the wall across from the one it came by. */
const crossed = ([from, to]: readonly [Seen, Seen]) => from.x < 0 !== to.x < 0 && Math.abs(from.x - to.x) > 1440;
/** One in the middle of its way, with this one reaction. */
function touched(kind: Kind, reaction: Partial<Reaction>, seed = 3) {
    const left = nothingLeft();
    const habit = { ...HABITS[kind], reactions: [{ weight: 1, seconds: [2, 2] as const, ...reaction }] };
    const crossing = startCrossing(habit, seeded(seed), WIDE, trailOf(left));
    while (crossing.x < 300 || crossing.x > 1140 || crossing.y < 250 || crossing.y > 600) {
        crossing.step(STEP, WIDE);
        if (crossing.isOver) return touched(kind, reaction, seed + 1);
    }
    return { crossing, left };
}
const run = (crossing: Crossing, seconds: number, each: () => void = () => undefined) => {
    for (let time = 0; time < seconds; time += STEP) {
        crossing.step(STEP, WIDE);
        each();
    }
};

/** How far `seconds` of a current carry a turtle to the right, against calm water. */
function drifts(flow: number, seed: number, seconds: number): number {
    const [swept, calm] = [flow, 0].map((now) => {
        const { crossing } = touched('turtle', {}, seed);
        const from = crossing.x;
        for (let time = 0; time < seconds; time += STEP) crossing.step(STEP, WIDE, false, now);
        return crossing.x - from;
    }) as [number, number];
    return swept - calm;
}

/** How far a turtle goes in three seconds. */
function goes(isSpeaking: boolean): number {
    const { crossing } = touched('turtle', {});
    const { x, y } = crossing;
    for (let time = 0; time < 3; time += STEP) crossing.step(STEP, WIDE, isSpeaking);
    return Math.hypot(crossing.x - x, crossing.y - y);
}

/** How long turtles stay, that take this way far more readily than any other: seconds, on average. */
function stays(way: 'hurry' | 'home'): number {
    const habit = { ...HABITS.turtle, ways: { [way]: 1000 } };
    const seen = SEEDS.slice(0, 30).map((seed) => send(habit, seed, WIDE).seen.length * STEP);
    return seen.reduce((sum, seconds) => sum + seconds, 0) / seen.length;
}

/** How many strokes a turtle makes in two seconds, at so many times its pace. */
function strokes(hurry: Reaction['hurry']): number {
    const { crossing } = touched('turtle', { hurry });
    let [made, last] = [0, crossing.moment.stroke];
    crossing.touch(AFAR);
    run(crossing, 1.9, () => {
        const { stroke } = crossing.moment;
        made += (stroke - last + 1) % 1;
        last = stroke;
    });
    return made;
}

describe.each(KINDS)('%s, on its way', (kind) => {
    const habit = HABITS[kind];
    const wide = SEEDS.map((seed) => send(habit, seed, WIDE));

    it('comes in from out of sight, shows, and always leaves', () => {
        for (const room of [WIDE, PHONE])
            for (const { crossing, seen } of room === WIDE ? wide : SEEDS.map((seed) => send(habit, seed, room, 7))) {
                expect(crossing.isOver).toBe(true);
                expect(isIn(seen[0]!, room)).toBe(false);
                expect(isIn(seen.at(-1)!, room)).toBe(false);
                expect(seen.some((at) => isIn(at, room))).toBe(true);
            }
    });

    it('stays a few seconds or minutes, fast or slow, and may turn back', () => {
        const seconds = wide
            .map(({ seen }) => seen.filter((at) => isIn(at, WIDE)).length * STEP)
            .toSorted((a, b) => a - b);
        expect(seconds[0]).toBeLessThan(20);
        expect(seconds.at(-1)).toBeGreaterThan(60);
        expect(seconds.at(-1)).toBeLessThan(300);
        const ends = wide.map(({ seen }) => [seen[0]!, seen.at(-1)!] as const);
        expect(share(ends, crossed)).toBeGreaterThan(0.1);
        expect(share(ends, ([from, to]) => Math.abs(from.x - to.x) < 40)).toBeGreaterThan(0.05);
        const speeds = wide.map(({ seen }) => Math.max(...seen.map(({ speed }) => speed)));
        // A jellyfish drifts, hardly ever in a hurry
        expect(Math.max(...speeds) / Math.min(...speeds)).toBeGreaterThan(kind === 'jellyfish' ? 2 : 3);
    });

    it('never comes or leaves by the surface where the words are, on a phone', () => {
        for (const seed of SEEDS) {
            const { seen } = send(habit, seed, PHONE, 5);
            expect(Math.min(...seen.map(({ y }) => y))).toBeGreaterThan(250);
        }
    });

    it('is the same again from one seed', () => {
        expect(send(habit, 11, WIDE, 6).seen).toEqual(send(habit, 11, WIDE, 6).seen);
    });

    it('is never drawn as a line as it turns round', () => {
        for (const { seen } of wide)
            expect(Math.min(...seen.map(({ facing }) => Math.abs(facing)))).toBeGreaterThan(0.29);
    });

    it('goes head first, when it looks where it goes', () => {
        if (habit.looks !== 'ahead') return;
        for (const seed of SEEDS) {
            const crossing = startCrossing(habit, seeded(seed), WIDE, trailOf(nothingLeft()));
            const heads: boolean[] = [];
            while (!crossing.isOver) {
                const { x } = crossing;
                crossing.step(STEP, WIDE);
                const { facing, tilt } = crossing.moment;
                const across = crossing.x - x;
                // Its head is drawn on its right, faced and tilted with it
                if (Math.abs(across) > 10 * STEP) heads.push(facing * Math.cos(tilt) * across > 0);
            }
            // One that only goes up or down has none to show
            if (heads.length > 0) expect(share(heads, Boolean), `seed ${seed}`).toBeGreaterThan(0.75);
        }
    });

    it('does something when touched, not again until it is done, and then something else', () => {
        for (const seed of SEEDS.slice(0, 20)) {
            const crossing = startCrossing(habit, seeded(seed), WIDE, trailOf(nothingLeft()));
            run(crossing, 3);
            expect(crossing.touch(AFAR)).toBe(true);
            expect(crossing.touch(AFAR)).toBe(false);
            run(crossing, 5);
            expect(crossing.isOver || crossing.touch(AFAR)).toBe(true);
        }
        // Two it tells apart by their length, the first much the likelier: never twice running
        const reactions = [
            { weight: 1000, seconds: [1, 1], dye: true },
            { weight: 1, seconds: [1, 1] }
        ] as const;
        const left = nothingLeft();
        const crossing = startCrossing({ ...habit, reactions }, seeded(4), WIDE, trailOf(left));
        const dyes = Array.from({ length: 6 }, () => {
            crossing.touch(AFAR);
            run(crossing, 1.2);
            return left.dyes;
        });
        expect(dyes).toEqual([1, 1, 2, 2, 3, 3]);
    });
});

describe('what a creature does when touched', () => {
    it('lets out its bubbles one after another, and its ink at once', () => {
        const { crossing, left } = touched('octopus', { bubbles: [4, 4], ink: true });
        crossing.touch(AFAR);
        expect(left).toEqual({ bubbles: 0, ink: 1, dyes: 0 });
        run(crossing, 1);
        expect(left.bubbles).toBeGreaterThan(0);
        expect(left.bubbles).toBeLessThan(4);
        run(crossing, 1.5);
        expect(left).toEqual({ bubbles: 4, ink: 1, dyes: 0 });
    });

    it('lights up as many times as drawn, then is as before', () => {
        const { crossing } = touched('turtle', { glow: [3, 3] });
        crossing.touch(AFAR);
        const glows: number[] = [];
        run(crossing, 2.2, () => glows.push(crossing.glow));
        const peaks = glows.filter(
            (glow, at) => glow > 0.9 && glow > (glows[at - 1] ?? 0) && glow >= (glows[at + 1] ?? 0)
        );
        expect(peaks).toHaveLength(3);
        expect(glows.at(-1)).toBeCloseTo(0);
    });

    it('turns all the way round, and ends as it was', () => {
        const { crossing } = touched('octopus', { spins: [1, 1] });
        const { tilt } = crossing.moment;
        crossing.touch(AFAR);
        const tilts: number[] = [];
        run(crossing, 1.95, () => tilts.push(Math.abs(crossing.moment.tilt - tilt)));
        expect(Math.max(...tilts)).toBeGreaterThan(TURN * 0.8);
        run(crossing, 0.2);
        expect(Math.abs(crossing.moment.tilt - tilt)).toBeLessThan(1);
    });

    it('darts away from the finger, and stays in the water it swims in', () => {
        const { crossing } = touched('octopus', { dash: { pace: [6, 6], way: 'away' } });
        const { x } = crossing;
        crossing.touch({ x: x + 10, y: crossing.y });
        run(crossing, 0.8);
        expect(crossing.x).toBeLessThan(x - 60);
        for (const seed of SEEDS.slice(0, 20)) {
            const { crossing: down } = touched('turtle', { dash: { pace: [8, 8], way: 'down' } }, seed);
            down.touch(AFAR);
            run(down, 2);
            expect(down.y).toBeLessThan(WIDE.bottom + 120);
        }
    });

    it('darts backward, the way its tail points, whichever way it looks', () => {
        for (const seed of SEEDS.slice(0, 20)) {
            const { crossing } = touched('shrimp', { dash: { pace: [6, 6], way: 'back' } }, seed);
            const { x, moment } = crossing;
            const { facing } = moment;
            crossing.touch(AFAR);
            run(crossing, 0.3);
            expect((crossing.x - x) * Math.sign(facing), `seed ${seed}`).toBeLessThan(-10);
        }
    });

    it('hurries its strokes', () => {
        expect(strokes([3, 3])).toBeCloseTo(strokes([1, 1]) * 3);
    });

    it('goes slower while it speaks', () => {
        expect(goes(true)).toBeLessThan(goes(false) * 0.8);
    });

    it('is carried along by a current, the way it flows, each as readily as it lets it', () => {
        const seeds = SEEDS.slice(0, 20);
        for (const seed of seeds) {
            expect(drifts(1, seed, 3)).toBeGreaterThan(15);
            expect(drifts(-1, seed, 3)).toBeLessThan(0);
        }
        // Before it swims back against it: in the very first frame, how readily it lets it
        const lets = seeds.map((seed) => drifts(1, seed, STEP) / STEP);
        expect(Math.min(...lets)).toBeGreaterThanOrEqual(11.9);
        expect(Math.max(...lets)).toBeLessThanOrEqual(34.1);
        expect(Math.max(...lets) - Math.min(...lets)).toBeGreaterThan(10);
    });

    it('takes the ways its kind likes more often than the others', () => {
        expect(stays('home')).toBeGreaterThan(stays('hurry') * 3);
    });

    it('keeps its stops out from behind the words, where it can', () => {
        const words = { left: 0, top: 130, width: 700, height: 300 };
        const hidden = (room: Waters) => {
            const seen = SEEDS.flatMap((seed) => send(HABITS.octopus, seed, room).seen).filter((at) => isIn(at, room));
            return share(seen, ({ x, y }) => x < words.width && y < words.top + words.height && y > words.top);
        };
        expect(hidden({ ...WIDE, words })).toBeLessThan(hidden(WIDE) * 0.7);
    });
});
