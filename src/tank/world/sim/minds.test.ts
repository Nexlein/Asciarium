import { describe, expect, it } from 'vitest';
import { personalityOf } from '../personality.ts';
import { addFish } from './entering.ts';
import { FOLLOW, TANK, fishIn, run, runUntil } from './fixture.ts';
import { leaveBy } from './leaving.ts';
import { scatter } from './meals.ts';
import { doing } from './minds.ts';
import { STEP, middleOf } from './place.ts';
import { pointAt } from './sights.ts';
import { hold, release } from './swim.ts';
import type { Aim, Depth, Sight, Swimmer, World } from './types.ts';
import { createWorld, removeFish } from './world.ts';

const SOCIAL = { social: 1 };
const CURIOUS = { curious: 1 };

/** The fish that go along with this one. */
const following = (world: World, id: string) =>
    world.fish.filter(({ mind: { aim } }) => aim?.kind === 'follow' && aim.id === id);

/** Has this fish face the other way at once. */
function turnAbout(fish: Swimmer): void {
    fish.facing = fish.facing === 'right' ? 'left' : 'right';
}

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

/** The owner's fish among six loners. */
function reign(seed: number) {
    const world = createWorld(seed, TANK);
    const king = fishIn(world, { id: 'king', x: 700, line: 400, dress: 1 });
    for (let at = 0; at < 6; at++) fishIn(world, { id: String(at), x: 400 + 100 * at, line: 200 + 66 * at });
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

    it('takes in a sociable fish near enough: the nearest shoal first', () => {
        const world = createWorld(1, TANK);
        for (const [id, x] of [
            ['far', 1000],
            ['near', 750]
        ] as const) {
            fishIn(world, { id, x });
            fishIn(world, { id: `${id}-second`, x, line: 440 }).mind.aim = { ...FOLLOW, id };
        }
        const fish = fishIn(world, { id: 'fish', temper: SOCIAL });
        const beyond = fishIn(world, { id: 'beyond', x: 60, temper: SOCIAL });
        for (const { mind } of [fish, beyond]) mind.next = 0;
        run(world, STEP);
        expect(followOf(fish).id).toBe('near');
        expect(beyond.mind.aim).toBeUndefined();
    });

    it('calls only the sociable that swim free: no loner, nor the one looked at', () => {
        const world = createWorld(1, TANK);
        const caller = fishIn(world, { id: 'caller', line: 300, temper: SOCIAL });
        for (const [at, id] of ['other', 'held', 'leaving'].entries())
            fishIn(world, { id, line: 350 + 50 * at, temper: SOCIAL });
        fishIn(world, { id: 'loner', line: 500 });
        hold(world, 'held');
        leaveBy(
            world,
            world.fish.find(({ id }) => id === 'leaving')!,
            { way: 'up', took: 2, nose: 20 }
        );
        caller.mind.next = 0;
        run(world, STEP);
        expect(world.fish.filter(({ mind }) => mind.aim).map(({ id }) => id)).toEqual(['other']);
    });

    it('takes in none once it is full, nor while its first one is held', () => {
        for (const [others, isHeld, joins] of [
            [1, false, true],
            [3, false, false],
            [1, true, false]
        ] as const) {
            const world = createWorld(1, TANK);
            fishIn(world, { id: 'lead' });
            for (let at = 0; at < others; at++)
                fishIn(world, { id: String(at), line: 480 + 40 * at }).mind.aim = { ...FOLLOW, id: 'lead', below: 80 };
            const fish = fishIn(world, { id: 'fish', temper: SOCIAL });
            if (isHeld) hold(world, 'lead');
            fish.mind.next = 0;
            run(world, STEP);
            expect(fish.mind.aim !== undefined, `${others} others, ${isHeld ? 'held' : 'free'}`).toBe(joins);
        }
    });

    it('turns back for its first one once it is far ahead of it', () => {
        for (const [ahead, turns] of [
            [120, false],
            [400, true]
        ] as const) {
            const world = createWorld(1, TANK);
            fishIn(world, { id: 'lead', x: 400 });
            const other = fishIn(world, { id: 'other', x: 400 + ahead, line: 440 });
            other.mind.aim = { ...FOLLOW, id: 'lead', beside: 0 };
            expect(
                runUntil(world, 2, () => other.turn !== undefined),
                `${ahead} ahead`
            ).toBe(turns);
        }
    });

    it("swims at its first one's side, going the same way, each on a line of its own", () => {
        for (const seed of [1, 2, 3, 4]) {
            const { world, lead, other } = pair(seed);
            // Its place moves, by its own draw; held still here, to measure from it
            expect(followOf(other).sway.far).toBeGreaterThan(0);
            const { beside, below } = Object.assign(followOf(other), { left: 60, sway: FOLLOW.sway });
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

    it('moves ahead and back in its place as it goes, so no two keep a set distance', () => {
        const world = createWorld(1, TANK);
        world.tank = { ...TANK, right: 6000 };
        fishIn(world, { id: 'lead', x: 400, line: 400 });
        const others = [40, 80].map((far, at) => {
            const other = fishIn(world, { id: String(at), x: 440, line: 440 - 80 * at });
            other.mind.aim = { ...FOLLOW, id: 'lead', below: 40 - 80 * at, sway: { far, rate: 0.5, phase: at } };
            return other;
        });
        run(world, 10);
        const spans = others.map(() => ({ least: Infinity, most: -Infinity }));
        run(world, 14, () => {
            for (const [at, span] of spans.entries()) {
                const ahead = others[at]!.x - world.fish[0]!.x;
                span.least = Math.min(span.least, ahead);
                span.most = Math.max(span.most, ahead);
            }
        });
        const [near, far] = spans.map(({ least, most }) => most - least);
        expect(near).toBeGreaterThan(40);
        expect(far).toBeGreaterThan(near! * 1.5);
    });

    it('turns round after its first one, a moment later', () => {
        const { world, lead, other } = pair();
        expect(runUntil(world, 40, () => !lead.turn && !other.turn && other.facing === lead.facing)).toBe(true);
        Object.assign(followOf(other), { left: 60 });
        const { facing } = lead;
        expect(runUntil(world, 40, () => lead.turn !== undefined)).toBe(true);
        expect([other.facing, other.turn]).toEqual([facing, undefined]);
        expect(runUntil(world, 6, () => other.turn !== undefined)).toBe(true);
    });

    it('waits for its first one short of a wall, not with its nose on the glass', () => {
        for (const beside of [70, 200, 300]) {
            const world = createWorld(1, TANK);
            const lead = fishIn(world, { id: 'lead', x: 900, line: 400 });
            const other = fishIn(world, { id: 'other', x: 880, line: 440 });
            other.mind.aim = { ...FOLLOW, id: 'lead', beside, lag: 0.5 };
            let pressed = 0;
            run(world, 30, () => {
                const isAtGlass = other.x + other.width > TANK.right - 4 || other.x < TANK.left + 4;
                if (isAtGlass && !other.turn) pressed += STEP;
            });
            expect(lead.facing).toBe('left');
            expect(pressed, `${beside} ahead`).toBeLessThan(0.5);
        }
    });

    it('swims on once turned away from the wall, though its place is still there', () => {
        const world = createWorld(1, TANK);
        const lead = fishIn(world, { id: 'lead', x: TANK.right - 100, facing: 'left' });
        const other = fishIn(world, { id: 'other', x: TANK.right - 140, line: 440, facing: 'left' });
        other.mind.aim = { ...FOLLOW, id: 'lead', beside: 200 };
        run(world, 1);
        const { x } = other;
        run(world, 1);
        expect(lead.x).toBeLessThan(TANK.right - 100);
        expect(x - other.x).toBeGreaterThan(other.speed * 0.1);
    });

    it('turns round after its lag each time, not at once as its last turn ends', () => {
        const { world, lead, other } = pair();
        Object.assign(followOf(other), { lag: 0.8, left: 60, beside: 0 });
        lead.x = other.x;
        lead.facing = other.facing;
        // Its first one round, then round again while it turns
        turnAbout(lead);
        expect(runUntil(world, 3, () => other.turn !== undefined)).toBe(true);
        turnAbout(lead);
        expect(runUntil(world, 8, () => other.turn === undefined)).toBe(true);
        expect(runUntil(world, 0.7, () => other.turn !== undefined)).toBe(false);
        expect(runUntil(world, 2, () => other.turn !== undefined)).toBe(true);
    });

    it('is lost to one left far behind, and to one pressed over its first by the surface or the sand', () => {
        const far = pair();
        far.other.x = far.lead.x > 700 ? TANK.left : TANK.right - far.other.width;
        far.lead.x = far.lead.x > 700 ? TANK.right - far.lead.width : TANK.left;
        run(far.world, STEP);
        expect(far.other.mind.aim).toBeUndefined();
        const { world, lead, other } = pair();
        const { below } = followOf(other);
        lead.y = below > 0 ? TANK.bottom : TANK.top;
        lead.line = lead.y;
        lead.lane = below > 0 ? 1 : 0;
        run(world, STEP);
        expect(other.mind.aim).toBeUndefined();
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
                lead.mind.aim = { kind: 'rest', lane: 0.9, climb: 20, pace: 0.3, left: 20 };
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

    it('sees nothing behind it, till it has turned round', () => {
        for (const seed of [1, 2, 3, 4]) {
            const { world, fish, looks } = curious({ seed, x: 1000 });
            expect(runUntil(world, 30, looks)).toBe(true);
            expect([fish.facing, fish.x > TURTLE.x]).toEqual(['left', true]);
        }
    });

    it('swims on past a creature that swims past it, turns back to it, and only then looks its fill', () => {
        const { world, fish, looks } = curious();
        expect(runUntil(world, 20, looks)).toBe(true);
        const look = fish.mind.aim as Extract<Aim, { kind: 'look' }>;
        Object.assign(look, { left: 60, stay: 2 });
        world.passers = [{ ...TURTLE, x: fish.x - 40 }];
        expect(runUntil(world, 20, () => fish.facing === 'left' && !fish.turn)).toBe(true);
        expect([looks(), look.stay]).toEqual([true, 2]);
        expect(fish.x).toBeGreaterThan(world.passers[0]!.x);
        expect(runUntil(world, 6, () => !looks())).toBe(true);
    });

    it('swims on, its time up with its back to it: it turns round to go, never to come back', () => {
        const { world, fish, looks } = curious();
        expect(runUntil(world, 20, looks)).toBe(true);
        world.passers = [{ ...TURTLE, x: fish.x - 40 }];
        run(world, STEP);
        fish.mind.aim!.left = STEP / 2;
        run(world, STEP);
        expect([looks(), fish.turn, fish.facing]).toEqual([false, undefined, 'right']);
    });

    it('makes up its mind once for each thing there is to see', () => {
        // Another one is there to be seen: most fish go and look, unless they never come to face it
        const looked = [1, 2, 3, 4, 5, 6, 7, 8].filter((seed) => {
            const { world, fish, looks } = curious({ seed });
            runUntil(world, 20, looks);
            runUntil(world, 40, () => !looks());
            expect(runUntil(world, 40, looks)).toBe(false);
            world.passers = [{ ...TURTLE, id: 'turtle-1', x: middleOf(fish).x + 200 }];
            return runUntil(world, 30, looks);
        });
        expect(looked.length).toBeGreaterThan(4);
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

    it('turns round a moment after the creature is gone or far from it, not on over where it was', () => {
        const waits = [1, 2, 3, 4].flatMap((seed) =>
            [[], [{ ...TURTLE, x: 3000 }]].map((passers) => {
                const { world, fish, looks } = curious({ seed });
                expect(runUntil(world, 20, looks)).toBe(true);
                run(world, 4);
                world.passers = passers;
                const from = world.t;
                expect(runUntil(world, 3, () => fish.turn !== undefined)).toBe(true);
                expect(fish.mind.aim).toBeUndefined();
                return world.t - from;
            })
        );
        expect(Math.min(...waits)).toBeGreaterThan(0.5);
        expect(Math.max(...waits) - Math.min(...waits)).toBeGreaterThan(0.3);
    });

    it('looks no more at a creature gone while the visitor holds it', () => {
        const { world, fish, looks } = curious();
        expect(runUntil(world, 20, looks)).toBe(true);
        hold(world, fish.id);
        run(world, 1);
        expect(doing(world, fish)).toEqual({ kind: 'looks', at: 'turtle', id: TURTLE.id });
        world.passers = [];
        run(world, 2 * STEP);
        expect(doing(world, fish)).toEqual({ kind: 'swims' });
    });

    it('stays a moment where the mouse was once it moves off, and says what it looked at', () => {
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

    it.each([1, 2, 3, 4])('is one of a few at a time, each at its own height (seed %i)', (seed) => {
        const world = createWorld(seed, TANK);
        world.passers = [TURTLE];
        for (let at = 0; at < 12; at++)
            fishIn(world, { id: String(at), x: 500 + 20 * at, line: 200 + 35 * at, temper: CURIOUS });
        let most = 0;
        let least = Infinity;
        run(world, 30, () => {
            const heights = world.fish.flatMap(({ mind: { aim } }) => (aim?.kind === 'look' ? aim.below : []));
            most = Math.max(most, heights.length);
            if (heights.length === 2) least = Math.min(least, Math.abs(heights[0]! - heights[1]!));
        });
        expect(most).toBe(2);
        expect(least).toBeGreaterThan(18);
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
        // Not quite: no two rests are as far apart
        expect(fish.mind.tired).toBeGreaterThan(0);
        expect(fish.mind.tired).toBeLessThan(0.3);
        expect(runUntil(world, 40, () => fish.home === undefined)).toBe(true);
        expect(fish.lane).toBeCloseTo(lane, 2);
    });
});

describe('what a fish has in mind', () => {
    it('gives way to a crumb', () => {
        const world = createWorld(1, TANK);
        const fish = fishIn(world, { x: 600, line: 200 });
        fish.mind.aim = { kind: 'rest', lane: 0.95, climb: 20, pace: 0.3, left: 30 };
        scatter(world, 700);
        expect(runUntil(world, 10, () => fish.eating.meal !== undefined)).toBe(true);
        expect(fish.mind.aim).toBeUndefined();
        expect(doing(world, fish)).toEqual({ kind: 'eats' });
    });

    it('lets a hop under way end first: cut short, it would drop', () => {
        const { world, fish, looks } = curious();
        // A hop that does not end, the turtle before it still
        run(world, 20, () => {
            fish.x = 500;
            fish.move.now = { kind: 'hop', left: 1, took: 2, height: 20 };
            expect(looks()).toBe(false);
        });
        expect(runUntil(world, 20, looks)).toBe(true);
    });

    it('waits while the visitor looks at the fish', () => {
        const world = createWorld(1, TANK);
        const fish = fishIn(world);
        fish.mind.aim = { kind: 'rest', lane: 0.95, climb: 20, pace: 0.3, left: 2 };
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
            // Each its own way to swim, hops and roams among them
            for (let at = 0; at < 16; at++) {
                const temper = { social: 0.9, curious: 0.9, bold: 0.2, stamina: 40 };
                const personality = { ...personalityOf({ id: `${seed}-${at}` }), temper };
                addFish(world, { id: String(at), personality, width: 80, height: 18, count: 8, depth: 1 });
            }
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
        const visits = Array.from({ length: 40 }, (_, seed) => {
            const { world, court } = reign(seed);
            return runUntil(world, 90, () => court().length > 0);
        });
        const share = visits.filter(Boolean).length / visits.length;
        expect(share).toBeGreaterThan(0.05);
        expect(share).toBeLessThan(0.4);
    });

    it('says so, and each of its court', () => {
        const seed = Array.from({ length: 40 }, (_, at) => at).find((at) => {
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

    it('has none come of its own will, however sociable', () => {
        const world = createWorld(1, TANK);
        fishIn(world, { id: 'king', dress: 1 });
        fishIn(world, { id: 'called', line: 520 }).mind.aim = { ...FOLLOW, id: 'king', below: 120 };
        const fish = fishIn(world, { id: 'fish', line: 300, temper: SOCIAL });
        fish.mind.next = 0;
        run(world, STEP);
        expect(fish.mind.next).toBeGreaterThan(1);
        expect(fish.mind.aim).toBeUndefined();
    });

    it('follows none, nor goes to look at anything, nor rests', () => {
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
        second.mind.aim = { ...FOLLOW, id: '0' };
        expect(doing(world, second)).toEqual({ kind: 'follows', id: '0' });
        expect(doing(world, first)).toEqual({ kind: 'followed', id: '1' });
        third.mind.aim = { ...FOLLOW, id: '0', below: -40 };
        expect(doing(world, first)).toEqual({ kind: 'leads', count: 3 });
    });

    it('is swimming about, or hungry once it is much hungrier than it need be to eat', () => {
        const world = createWorld(1, TANK);
        const fish = fishIn(world, { appetite: { want: 0.5, start: 0.8 } });
        expect(doing(world, fish)).toEqual({ kind: 'swims' });
        fish.eating.hunger = 1;
        fish.personality.appetite.want = 0.3;
        expect(doing(world, fish)).toEqual({ kind: 'hungry' });
        // One far behind the crumbs, which can take none, asks for none
        fish.depth = 0;
        expect(doing(world, fish)).toEqual({ kind: 'swims' });
    });
});
