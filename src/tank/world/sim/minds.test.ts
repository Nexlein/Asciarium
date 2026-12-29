import { describe, expect, it } from 'vitest';
import { TANK, fishIn, run, runUntil } from './fixture.ts';
import { leaveBy } from './leaving.ts';
import { scatter } from './meals.ts';
import { doing } from './minds.ts';
import { STEP, middleOf } from './place.ts';
import { pointAt } from './sights.ts';
import { hold, release } from './swim.ts';
import type { Depth, Sight, Swimmer, World } from './types.ts';
import { createWorld, removeFish } from './world.ts';

const SOCIAL = { social: 1 };
const CURIOUS = { curious: 1 };

/** The fish that go along with this one. */
const following = (world: World, id: string) =>
    world.fish.filter(({ mind: { aim } }) => aim?.kind === 'follow' && aim.id === id);

/** So many sociable fish close together, level by level, and none else. */
function sociable(count: number, seed = 1, apart = 34): World {
    const world = createWorld(seed, TANK);
    for (let at = 0; at < count; at++)
        fishIn(world, { id: String(at), x: 500 + 90 * (at % 3), line: 250 + apart * at, temper: SOCIAL });
    return world;
}

/** A shoal of two, met and swimming together: the first, and the one along with it. */
function pair(seed = 1): { world: World; lead: Swimmer; other: Swimmer } {
    const world = sociable(2, seed);
    const met = runUntil(world, 60, () => world.fish.some(({ mind }) => mind.aim?.kind === 'follow'));
    expect(met).toBe(true);
    const other = world.fish.find(({ mind }) => mind.aim?.kind === 'follow')!;
    const lead = world.fish.find((fish) => fish !== other)!;
    return { world, lead, other };
}

/** What a fish has in mind, as long as it goes along with another. */
function followOf({ mind: { aim } }: Swimmer) {
    if (aim?.kind !== 'follow') throw new Error('it follows none');
    return aim;
}

const TURTLE: Sight = { id: 'turtle-0', kind: 'turtle', x: 900, y: 400, reach: 50 };

/** A fish as curious as can be, and a turtle a way before it, or as told. */
function curious({ seed = 1, sight = TURTLE, x = 500 }: { seed?: number; sight?: Sight; x?: number } = {}) {
    const world = createWorld(seed, TANK);
    world.passers = [sight];
    const fish = fishIn(world, { x, line: 380, temper: CURIOUS });
    return { world, fish, looks: () => fish.mind.aim?.kind === 'look' };
}

/** The owner's fish among ten loners. */
function reign(seed: number) {
    const world = createWorld(seed, TANK);
    const king = fishIn(world, { id: 'king', x: 700, line: 400, dress: 1 });
    for (let at = 0; at < 10; at++) fishIn(world, { id: String(at), x: 400 + 60 * at, line: 200 + 40 * at });
    return { world, king, court: () => following(world, 'king') };
}

/** How far over or under its first the second of a pair swims, for many seeds; a name under one of them, or none. */
const rows = (named: boolean) =>
    Array.from({ length: 12 }, (_, seed) => {
        const world = createWorld(seed, TANK);
        fishIn(world, { id: 'mine', line: 400, named, temper: SOCIAL });
        fishIn(world, { id: 'other', line: 440, temper: SOCIAL });
        const second = () => world.fish.find(({ mind }) => mind.aim?.kind === 'follow');
        expect(runUntil(world, 90, () => second() !== undefined)).toBe(true);
        return Math.abs(followOf(second()!).below);
    });

describe('a shoal', () => {
    it('forms among the sociable, and parts after a while', () => {
        const { world, other } = pair();
        expect(runUntil(world, 45, () => other.mind.aim === undefined)).toBe(true);
    });

    it('is not for loners, however long they swim side by side', () => {
        const world = createWorld(1, TANK);
        for (let at = 0; at < 4; at++) fishIn(world, { id: String(at), line: 300 + 40 * at, temper: { social: 0.35 } });
        expect(runUntil(world, 120, () => world.fish.some(({ mind }) => mind.aim !== undefined))).toBe(false);
    });

    it("swims at its first one's side, going the same way, each on a line of its own", () => {
        for (const seed of [1, 2, 3, 4]) {
            const { world, lead, other } = pair(seed);
            const { beside, below } = Object.assign(followOf(other), { left: 60 });
            const off = () => Math.abs(middleOf(other).x - middleOf(lead).x - beside);
            const together = () => !lead.turn && !other.turn && other.facing === lead.facing;
            // Once in its place, it stays there
            expect(runUntil(world, 40, () => together() && off() < 5)).toBe(true);
            run(world, 1);
            for (let step = 0; step < 120 && together() && other.mind.aim; step++) {
                run(world, STEP);
                const height = middleOf(other).y - middleOf(lead).y;
                expect(off()).toBeLessThan(15);
                expect(Math.abs(height - below)).toBeLessThan(12);
                expect(Math.abs(height)).toBeGreaterThan(lead.height);
            }
        }
    });

    it('turns round after its first one, a moment later', () => {
        const { world, lead, other } = pair();
        run(world, 5);
        const { facing } = lead;
        const turned = (fish: Swimmer) => () => fish.facing !== facing;
        expect(runUntil(world, 40, turned(lead))).toBe(true);
        expect(other.facing).toBe(facing);
        expect(runUntil(world, 6, turned(other))).toBe(true);
    });

    it('is as large as a fifth of the fish that swim, four at least, and never in a chain', () => {
        for (const [count, most] of [
            [8, 4],
            [24, 5]
        ] as const) {
            const world = sociable(count, 3, 14);
            let largest = 0;
            run(world, 120, () => {
                for (const { id, mind } of world.fish) {
                    const along = following(world, id).length;
                    largest = Math.max(largest, along + 1);
                    if (along > 0) expect(mind.aim?.kind).not.toBe('follow');
                }
            });
            expect(largest).toBeGreaterThan(2);
            expect(largest).toBeLessThanOrEqual(most);
        }
    });

    it('is of one plane, and none of it outswims what the others can', () => {
        const world = createWorld(1, TANK);
        for (let at = 0; at < 3; at++)
            fishIn(world, { id: String(at), line: 300 + 40 * at, depth: at as Depth, temper: SOCIAL });
        expect(runUntil(world, 90, () => world.fish.some(({ mind }) => mind.aim !== undefined))).toBe(false);
        const slow = sociable(2);
        slow.fish[0]!.speed = 60;
        slow.fish[1]!.speed = 20;
        run(slow, 90, () => expect(slow.fish[1]!.mind.aim).toBeUndefined());
    });

    it('leaves room under a name: its rows are further apart', () => {
        expect(Math.min(...rows(true))).toBeGreaterThan(2.6 * 18);
        expect(Math.min(...rows(false))).toBeLessThan(1.8 * 18 + 1);
    });

    it('parts as its first one leaves, dives out of sight or rests', () => {
        const partings: ((world: World, lead: Swimmer) => void)[] = [
            (world, lead) => removeFish(world, lead.id),
            (world, lead) => leaveBy(world, lead, { way: 'up', took: 2, nose: 20 }),
            (_, lead) => {
                lead.mind.aim = { kind: 'rest', lane: 0.9, pace: 0.3, left: 20 };
            }
        ];
        for (const part of partings) {
            const { world, lead, other } = pair();
            part(world, lead);
            run(world, STEP);
            expect(other.mind.aim).toBeUndefined();
        }
    });

    it('parted, each goes back to the height it swam at', () => {
        const { world, other } = pair();
        const { home } = other;
        expect(home).toBeDefined();
        runUntil(world, 45, () => other.mind.aim === undefined);
        other.personality = { ...other.personality, temper: { ...other.personality.temper, social: 0 } };
        expect(runUntil(world, 30, () => other.home === undefined)).toBe(true);
        expect(other.lane).toBeCloseTo(home!, 2);
    });
});

describe('a curious fish', () => {
    it('goes to a creature passing by, stops before it, looks a while, then turns round', () => {
        const { world, fish, looks } = curious();
        expect(runUntil(world, 20, looks)).toBe(true);
        const nose = () => TURTLE.x - TURTLE.reach - fish.x - fish.width;
        expect(runUntil(world, 15, () => fish.pace < 0.05 && nose() < 130)).toBe(true);
        expect(nose()).toBeGreaterThan(40);
        expect(fish.facing).toBe('right');
        expect(runUntil(world, 12, () => !looks())).toBe(true);
        expect(runUntil(world, 6, () => fish.facing === 'left')).toBe(true);
    });

    it('turns round first for one behind it', () => {
        const { world, fish, looks } = curious({ x: 1100 });
        expect(runUntil(world, 20, looks)).toBe(true);
        expect(runUntil(world, 6, () => fish.facing === 'left')).toBe(true);
        expect(fish.x).toBeGreaterThan(TURTLE.x);
    });

    it('makes up its mind once for each thing there is to see', () => {
        const { world, fish, looks } = curious();
        runUntil(world, 20, looks);
        runUntil(world, 40, () => !looks());
        expect(runUntil(world, 40, looks)).toBe(false);
        world.passers = [{ ...TURTLE, id: 'turtle-1', x: middleOf(fish).x + 200 }];
        expect(runUntil(world, 30, looks)).toBe(true);
    });

    it('is not every fish: one curious of nothing swims on', () => {
        const world = createWorld(1, TANK);
        world.passers = [TURTLE];
        const fish = fishIn(world, { line: 380 });
        expect(runUntil(world, 60, () => fish.mind.aim !== undefined)).toBe(false);
    });

    it('comes to a mouse kept still, without swimming under it', () => {
        for (const seed of [1, 2, 3, 4, 5]) {
            const world = createWorld(seed, TANK);
            const mouse = { x: 800, y: 400 };
            const fish = fishIn(world, { x: 500, line: 380, temper: CURIOUS });
            pointAt(world, mouse);
            expect(runUntil(world, 20, () => fish.mind.aim?.kind === 'look')).toBe(true);
            run(world, 20, () => {
                const over = fish.x <= mouse.x && mouse.x <= fish.x + fish.width;
                const level = fish.y <= mouse.y && mouse.y <= fish.y + fish.height;
                if (fish.mind.aim) expect(over && level).toBe(false);
            });
        }
    });

    it('stays a moment where it is once the thing is gone, and says what it looked at', () => {
        const world = createWorld(1, TANK);
        const fish = fishIn(world, { x: 500, line: 380, temper: CURIOUS });
        pointAt(world, { x: 800, y: 400 });
        runUntil(world, 20, () => fish.mind.aim?.kind === 'look');
        run(world, 4);
        pointAt(world, undefined);
        run(world, 1);
        expect(doing(world, fish)).toMatchObject({ kind: 'looks', at: 'mouse' });
        // The visitor looks at it then: it keeps saying so
        hold(world, fish.id);
        run(world, 10);
        expect(doing(world, fish)).toMatchObject({ kind: 'looks', at: 'mouse' });
        release(world, fish.id);
        expect(runUntil(world, 2, () => fish.mind.aim === undefined)).toBe(true);
    });

    it('is one of a few at a time, each at its own height', () => {
        const world = createWorld(2, TANK);
        world.passers = [TURTLE];
        for (let at = 0; at < 12; at++)
            fishIn(world, { id: String(at), x: 500 + 20 * at, line: 200 + 35 * at, temper: CURIOUS });
        let most = 0;
        run(world, 30, () => {
            const heights = world.fish.flatMap(({ mind: { aim } }) => (aim?.kind === 'look' ? aim.below : []));
            most = Math.max(most, heights.length);
            for (const [at, height] of heights.toSorted((a, b) => a - b).entries())
                if (at > 0) expect(height - heights.toSorted((a, b) => a - b)[at - 1]!).toBeGreaterThan(18);
        });
        expect(most).toBe(2);
    });
});

describe('a tired fish', () => {
    it('goes down and rests, slower, then swims back to its height, fresh', () => {
        const world = createWorld(1, TANK);
        const fish = fishIn(world, { line: 250, temper: { stamina: 30 } });
        const { lane } = fish;
        expect(runUntil(world, 40, () => fish.mind.aim?.kind === 'rest')).toBe(true);
        run(world, 11);
        expect(fish.lane).toBeGreaterThan(lane + 0.25);
        expect(fish.pace).toBeLessThan(0.5);
        expect(doing(world, fish)).toEqual({ kind: 'rests' });
        fish.personality = { ...fish.personality, temper: { ...fish.personality.temper, stamina: Infinity } };
        expect(runUntil(world, 40, () => fish.mind.aim === undefined)).toBe(true);
        expect(fish.mind.tired).toBe(0);
        expect(runUntil(world, 40, () => fish.home === undefined)).toBe(true);
        expect(fish.lane).toBeCloseTo(lane, 2);
    });
});

describe('what a fish has in mind', () => {
    it('gives way to a crumb', () => {
        const world = createWorld(1, TANK);
        const fish = fishIn(world, { x: 600, line: 200 });
        fish.mind.aim = { kind: 'rest', lane: 0.95, pace: 0.3, left: 30 };
        scatter(world, 700);
        expect(runUntil(world, 10, () => fish.eating.meal !== undefined)).toBe(true);
        expect(fish.mind.aim).toBeUndefined();
        expect(doing(world, fish)).toEqual({ kind: 'eats' });
    });

    it('lets a hop under way end first: cut short, it would drop', () => {
        const { world, fish, looks } = curious();
        // A hop that does not end
        run(world, 20, () => {
            fish.move.now = { kind: 'hop', left: 1, took: 2, height: 20 };
            expect(looks()).toBe(false);
        });
        expect(runUntil(world, 20, looks)).toBe(true);
    });

    it('waits while the visitor looks at the fish', () => {
        const world = createWorld(1, TANK);
        const fish = fishIn(world);
        fish.mind.aim = { kind: 'rest', lane: 0.95, pace: 0.3, left: 2 };
        hold(world, fish.id);
        run(world, 10);
        expect(fish.mind.aim).toMatchObject({ left: 2 });
        release(world, fish.id);
        run(world, 3);
        expect(fish.mind.aim).toBeUndefined();
    });

    it('goes with a fish swapped out', () => {
        const { world, other } = pair();
        leaveBy(world, other, { way: 'side', beyond: 30 });
        expect(other.mind.aim).toBeUndefined();
        run(world, 5);
        expect(other.mind.aim).toBeUndefined();
    });

    it('never makes a fish jump, nor sends it out of the tank', () => {
        for (const seed of [1, 2, 3]) {
            const world = createWorld(seed, TANK);
            for (let at = 0; at < 16; at++)
                fishIn(world, {
                    id: String(at),
                    x: 100 + 75 * at,
                    line: 140 + 34 * at,
                    temper: { social: 0.9, curious: 0.9, bold: 0.2, stamina: 40 }
                });
            world.passers = [TURTLE];
            run(world, STEP);
            const before = new Map(world.fish.map(({ id, y }) => [id, y]));
            const turning = new Set<string>();
            // The worst of the run, checked once: a check at each step of each fish takes seconds
            const worst = { jump: 0, left: Infinity, right: 0 };
            run(world, 90, () => {
                for (const { id, x, y, width, turn } of world.fish) {
                    // A turn's end moves its line to where its characters were drawn
                    if (!turning.has(id)) worst.jump = Math.max(worst.jump, Math.abs(y - before.get(id)!));
                    before.set(id, y);
                    worst.left = Math.min(worst.left, x);
                    worst.right = Math.max(worst.right, x + width);
                    if (turn) turning.add(id);
                    else turning.delete(id);
                }
            });
            expect(worst.jump).toBeLessThan(2);
            expect(worst.left).toBeGreaterThanOrEqual(TANK.left);
            expect(worst.right).toBeLessThanOrEqual(TANK.right + 1e-9);
        }
    });
});

describe("the owner's fish", () => {
    it('has a court now and then, of loners too, and seldom', () => {
        const visits = Array.from({ length: 60 }, (_, seed) => {
            const { world, court } = reign(seed);
            return runUntil(world, 90, () => court().length > 0);
        });
        const share = visits.filter(Boolean).length / visits.length;
        expect(share).toBeGreaterThan(0.05);
        expect(share).toBeLessThan(0.4);
    });

    it('says so, and each of its court', () => {
        const seed = Array.from({ length: 60 }, (_, at) => at).find((at) => {
            const { world, court } = reign(at);
            return runUntil(world, 90, () => court().length > 1);
        });
        const { world, king, court } = reign(seed!);
        runUntil(world, 90, () => court().length > 1);
        expect(doing(world, king)).toEqual({ kind: 'reigns' });
        for (const fish of court()) expect(doing(world, fish)).toEqual({ kind: 'escorts' });
        // Clear of its crown and of its name
        for (const fish of court()) expect(Math.abs(followOf(fish).below)).toBeGreaterThan(2.6 * king.height);
    });

    it('follows none, nor goes to look at anything', () => {
        const world = sociable(6);
        const king = fishIn(world, { id: 'king', line: 380, dress: 1, temper: { ...SOCIAL, ...CURIOUS, stamina: 10 } });
        world.passers = [TURTLE];
        expect(runUntil(world, 90, () => king.mind.aim !== undefined)).toBe(false);
    });
});

describe('what a fish is up to', () => {
    it('is following another, followed by one, or leading a shoal', () => {
        const world = sociable(3);
        const [first, second, third] = world.fish as [Swimmer, Swimmer, Swimmer];
        const along = { kind: 'follow', id: '0', beside: 40, below: 30, lag: 0, late: 0, left: 20 } as const;
        second.mind.aim = { ...along };
        expect(doing(world, second)).toEqual({ kind: 'follows', id: '0' });
        expect(doing(world, first)).toEqual({ kind: 'followed', id: '1' });
        third.mind.aim = { ...along, below: -30 };
        expect(doing(world, first)).toEqual({ kind: 'leads', count: 3 });
    });

    it('is swimming about, or hungry once it is much hungrier than it need be to eat', () => {
        const world = createWorld(1, TANK);
        const fish = fishIn(world, { appetite: { want: 0.5, start: 0.8 } });
        expect(doing(world, fish)).toEqual({ kind: 'swims' });
        fish.eating.hunger = 0.95;
        expect(doing(world, fish)).toEqual({ kind: 'hungry' });
    });
});
