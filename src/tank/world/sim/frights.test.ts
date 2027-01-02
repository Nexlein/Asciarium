import { describe, expect, it } from 'vitest';
import { doing } from './minds.ts';
import { FOLLOW, TANK, fishIn, run, runUntil } from './fixture.ts';
import { tap } from './frights.ts';
import { leaveBy } from './leaving.ts';
import { scatter } from './meals.ts';
import { STEP, farFrom, middleOf } from './place.ts';
import { pointAt } from './sights.ts';
import { hold } from './swim.ts';
import type { World } from './types.ts';
import { createWorld } from './world.ts';

/** Fish in a row, 200 pixels apart, all facing right; `touch` taps the first just behind its middle, and its fright
 * goes from each to the next. As timid as can be, unless told how bold. */
function row(count: number, bold = 0, seed = 1) {
    const world = createWorld(seed, { ...TANK, right: 1e5 });
    const fish = Array.from({ length: count }, (_, at) =>
        fishIn(world, { id: String(at), x: 300 + 200 * at, temper: { bold } })
    );
    const startledAt = new Map<string, number>();
    const note = () => {
        for (const { id, dash } of fish) if (dash > 0 && !startledAt.has(id)) startledAt.set(id, world.t);
    };
    return { world, fish, startledAt, note, touch: () => tap(world, 330, fish[0]!.y) };
}

/** How many of ten fish in a row so bold a fright from the first takes, for many seeds. */
const takenBy = (bold: number) =>
    Array.from({ length: 40 }, (_, seed) => {
        const { world, startledAt, note, touch } = row(10, bold, seed);
        touch();
        run(world, 4, note);
        return startledAt.size;
    });

describe('a tap', () => {
    it('startles the fish near it: they dart away from it, while a fish far off swims on', () => {
        const world = createWorld(1, TANK);
        const toward = fishIn(world, { id: 'toward', x: 600 });
        const away = fishIn(world, { id: 'away', x: 800 });
        const far = fishIn(world, { id: 'far', x: 1200 });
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

    it('reaches further or less far from tap to tap, and each fish darts off for a time of its own', () => {
        const reached: number[] = [];
        const dashes: number[] = [];
        for (let seed = 0; seed < 200; seed++) {
            const world = createWorld(seed, TANK);
            const near = fishIn(world, { id: 'near', x: 600 });
            const edge = fishIn(world, { id: 'edge', x: 600 + 110 + (60 * seed) / 200 });
            run(world, STEP);
            const { x, y } = middleOf(near);
            tap(world, x, y);
            dashes.push(near.dash);
            if (edge.dash > 0) reached.push(farFrom(edge, { x, y }));
        }
        // All those within 110 pixels, none past 170: in between, fewer and fewer
        expect(Math.min(...reached)).toBeLessThan(115);
        expect(Math.max(...reached)).toBeGreaterThan(150);
        expect(Math.max(...reached)).toBeLessThanOrEqual(170);
        expect(reached.length).toBeGreaterThan(60);
        expect(reached.length).toBeLessThan(140);
        expect(Math.min(...dashes)).toBeGreaterThanOrEqual(1.2);
        expect(Math.max(...dashes)).toBeLessThanOrEqual(1.8);
        expect(Math.max(...dashes) - Math.min(...dashes)).toBeGreaterThan(0.5);
    });

    it('is not trusted for a while: the fish look at a mouse kept still once more only seconds later', () => {
        const world = createWorld(1, TANK);
        pointAt(world, { x: 700, y: 400 });
        const seesMouse = () => world.sights.some(({ kind }) => kind === 'mouse');
        expect(runUntil(world, 3, seesMouse)).toBe(true);
        tap(world, 700, 400);
        run(world, STEP);
        // Over a control meanwhile, then back elsewhere, it is no more trusted
        pointAt(world, undefined);
        pointAt(world, { x: 740, y: 400 });
        expect(runUntil(world, 5, seesMouse)).toBe(false);
        expect(runUntil(world, 3, seesMouse)).toBe(true);
    });
});

describe('a fright', () => {
    it('goes from fish to fish, each a moment after the one before, and dies down', () => {
        const { world, fish, startledAt, note, touch } = row(12);
        touch();
        note();
        expect([...startledAt.keys()]).toEqual(['0']);
        run(world, 5, note);
        const times = [...startledAt.values()];
        expect(startledAt.size).toBeGreaterThan(2);
        // Not the whole row: it is weaker at each
        expect(startledAt.size).toBeLessThan(12);
        expect([...startledAt.keys()]).toEqual(fish.slice(0, startledAt.size).map(({ id }) => id));
        expect(times).toEqual(times.toSorted((a, b) => a - b));
        expect(new Set(times).size).toBe(times.length);
    });

    it('sends each away from the tap, less hard than the one it came from', () => {
        const { world, fish, touch } = row(6);
        for (const one of fish) one.facing = 'left';
        const force: number[] = [];
        touch();
        run(world, 3, () => {
            for (const [at, one] of fish.entries()) force[at] = Math.max(force[at] ?? 0, one.dash);
        });
        const taken = force.filter((dash) => dash > 0);
        expect(taken.length).toBeGreaterThan(2);
        expect(taken).toEqual(taken.toSorted((a, b) => b - a));
        for (const one of fish.slice(0, taken.length)) expect(one.facing).toBe('right');
    });

    it('takes the timid, and never the boldest', () => {
        expect(Math.max(...takenBy(1))).toBe(1);
        const [timid, middling] = [takenBy(0), takenBy(0.6)].map((all) => all.reduce((sum, one) => sum + one, 0));
        expect(timid).toBeGreaterThan(middling! * 1.5);
    });

    it('does not come back to a fish still shaken', () => {
        const { world, fish, touch } = row(3);
        const dashes = new Map(fish.map(({ id }) => [id, 0]));
        const before = new Map(fish.map(({ id }) => [id, 0]));
        const count = () => {
            for (const { id, dash } of fish) {
                if (dash > before.get(id)!) dashes.set(id, dashes.get(id)! + 1);
                before.set(id, dash);
            }
        };
        touch();
        count();
        run(world, 3.5, count);
        for (const times of dashes.values()) expect(times).toBeLessThanOrEqual(1);
    });

    it('leaves the fish looked at alone, and one on its way out', () => {
        const spared: [string, (world: World) => void][] = [
            ['held', (world) => hold(world, '1')],
            ['leaving', (world) => leaveBy(world, world.fish[1]!, { way: 'side', beyond: 30 })]
        ];
        for (const [name, spare] of spared) {
            // Before the fright, or as it is on its way to it
            for (const before of [true, false]) {
                const { world, startledAt, note, touch } = row(2);
                if (before) spare(world);
                touch();
                if (!before) spare(world);
                run(world, 3, note);
                expect([...startledAt.keys()], name).toEqual(['0']);
            }
        }
    });

    it('is what a fish says it had, for a few seconds', () => {
        const { world, fish, touch } = row(1);
        touch();
        expect(doing(world, fish[0]!)).toEqual({ kind: 'scared' });
        run(world, 3.9);
        expect(doing(world, fish[0]!)).toEqual({ kind: 'scared' });
        run(world, 4.2);
        expect(doing(world, fish[0]!).kind).not.toBe('scared');
    });

    it('tires, and puts off what a fish went to look at', () => {
        const { world, fish, touch } = row(1);
        const [one] = fish;
        one!.mind.tired = 0;
        one!.mind.aim = {
            kind: 'look',
            id: 'x',
            at: 'turtle',
            near: 50,
            below: 0,
            stay: 5,
            faces: true,
            climb: 40,
            left: 20
        };
        touch();
        expect(one!.mind.aim).toBeUndefined();
        expect(one!.mind.tired).toBeGreaterThan(0.1);
        run(world, STEP);
        expect(doing(world, one!)).toEqual({ kind: 'scared' });
    });

    it('tires a fish once, however many taps shake it', () => {
        const { world, fish, touch } = row(1);
        const [one] = fish;
        one!.mind.tired = 0;
        touch();
        const { tired } = one!.mind;
        for (let taps = 0; taps < 6; taps++) {
            run(world, 0.5);
            tap(world, middleOf(one!).x + 20, middleOf(one!).y);
        }
        expect(one!.mind.tired).toBeCloseTo(tired, 5);
    });

    it('comes before a crumb: it leaves the one it went for, darts off, then goes for one again', () => {
        const world = createWorld(1, TANK);
        const fish = fishIn(world, { x: 600, line: 200 });
        scatter(world, 760);
        const eats = () => fish.eating.meal !== undefined;
        expect(runUntil(world, 10, eats)).toBe(true);
        tap(world, middleOf(fish).x + 60, middleOf(fish).y);
        while (fish.dash > 0) {
            expect(doing(world, fish)).toEqual({ kind: 'scared' });
            expect(fish.facing).toBe('left');
            run(world, STEP);
        }
        expect(runUntil(world, 1, eats)).toBe(true);
        expect(doing(world, fish)).toEqual({ kind: 'eats' });
    });

    it('comes before a shoal, which holds: each darts its way, then goes along again', () => {
        const world = createWorld(1, TANK);
        const lead = fishIn(world, { id: 'lead', x: 800 });
        // Far behind its place, it would swim right to it
        const other = fishIn(world, { id: 'other', x: 400, line: 430 });
        other.mind.aim = { ...FOLLOW, id: 'lead', beside: 0, below: 30 };
        run(world, 1);
        tap(world, other.x + 90, other.y);
        const { x } = other;
        run(world, 1);
        expect(other.facing).toBe('left');
        expect(x - other.x).toBeGreaterThan(other.speed * 1.5);
        expect(runUntil(world, 12, () => other.facing === 'right')).toBe(true);
        expect(other.mind.aim).toMatchObject({ kind: 'follow', id: lead.id });
    });
});
