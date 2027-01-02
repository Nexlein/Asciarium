import { describe, expect, it, vi } from 'vitest';
import { LIST_SIZE } from '../../../../shared/api.ts';
import type { Me } from '../../../../shared/api.ts';
import type { Fish } from '../../../../shared/fish.ts';
import { isOwners } from '../../../../shared/owner.ts';
import { OWNERS, latest, numbered, ordinary } from '../../../../tests/fixtures.ts';
import { FADE, OUT_MOST } from './comings.ts';
import type { Ways } from './comings.ts';
import type { FishDrawer } from './fish-drawer.ts';
import { MADE, startSchool, SWAP_WAIT, VISITS } from './school.ts';
import { advance, createWorld, isOut, settleWorld, STEP } from '../sim.ts';
import type { Exit, Tank } from '../sim.ts';

const TANK: Tank = { left: 40, right: 1400, top: 120, bottom: 700, surface: 30 };

const pool = latest(60);
/** The same without the owner's fish, #0, which comes and goes at times of its own. */
const others = ordinary(59);
/** A fade's shortest and longest times, in seconds: each fade draws its own between. */
const [SHORTEST, LONGEST] = FADE;
/** A fade's time at the middle of its range, as every draw a half gives it. */
const MIDDLE = (SHORTEST + LONGEST) / 2;
/** A visitor without a fish. */
const NONE: Me = { status: 'none' };
/** How many fish swim here: fewer than a wide screen's, as the school counts none but the size it is given, and a world
 * of 24 takes three times as long to run. */
const SIZE = 8;

/** A drawer that keeps what it was told: the fish built, and each one's opacity at the last draw. */
function fakeDrawer() {
    const built = new Set<string>();
    const opacity = new Map<string, number>();
    const introduced: string[] = [];
    /** How long each name shows. */
    const named = new Map<string, number>();
    const drawer: FishDrawer = {
        add: (member) => (built.add(member.fish.id), { width: 100, height: 18, count: 8, head: 1 }),
        remove: (id) => void built.delete(id),
        refit: () => ({ width: 80, height: 18, count: 8, head: 1 }),
        introduce: (id, seconds) => {
            introduced.push(id);
            named.set(id, seconds);
        },
        draw: (swimmers, seen) => {
            opacity.clear();
            for (const swimmer of swimmers) opacity.set(swimmer.id, seen(swimmer.id));
        }
    };
    return { drawer, built, opacity, introduced, named };
}

/** A world and its school, the visitor holding one fish: the same each time (the world's seed). */
function heldAnother() {
    const world = createWorld(1, TANK);
    const school = startSchool(world, fakeDrawer().drawer, pool, NONE, SIZE);
    world.held = school.cast[6]!.fish.id;
    return { world, school };
}

/** Runs the world and the school for `seconds`, a frame at a time, `each` after every frame; `swapping` false as
 * while the list is open. The swaps made. */
function run(
    world: ReturnType<typeof createWorld>,
    school: ReturnType<typeof startSchool>,
    seconds: number,
    swapping = true,
    each?: () => void,
    frame = 1 / 60
): number {
    let swaps = 0;
    for (let i = 0; i < seconds / frame; i++) {
        advance(world, frame);
        if (school.frame(swapping)) swaps++;
        each?.();
    }
    return swaps;
}

describe('the fish on the page', () => {
    it("puts the cast in the world, the visitor's fish and the newest first, with the drawer's widths", () => {
        const world = createWorld(1, TANK);
        const { drawer, built } = fakeDrawer();
        const school = startSchool(world, drawer, pool, { status: 'swimming', fish: numbered(3) }, SIZE);
        expect(school.cast.map((member) => member.fish.number).slice(0, 2)).toEqual([3, 59]);
        expect(world.fish).toHaveLength(SIZE);
        expect(built.size).toBe(SIZE);
        expect(world.fish.every((swimmer) => swimmer.width === 100)).toBe(true);
        expect(world.fish.find((swimmer) => swimmer.id === numbered(59).id)?.marked).toBe(true);
    });

    it('swaps a fish every 15 to 30 seconds, never yours or the newest', () => {
        const world = createWorld(1, TANK);
        const school = startSchool(world, fakeDrawer().drawer, pool, { status: 'swimming', fish: numbered(3) }, SIZE);
        expect(run(world, school, 14)).toBe(0);
        const swaps = run(world, school, 400);
        expect(swaps).toBeGreaterThanOrEqual(13);
        expect(swaps).toBeLessThanOrEqual(27);
        expect(school.cast.map((member) => member.fish.number).slice(0, 2)).toEqual([3, 59]);
        // A swap may be fading still: both fish swim until it ends
        run(world, school, LONGEST + 0.1, false);
        expect(world.fish).toHaveLength(SIZE);
    });

    it('fades the leaving fish out as the new one fades in, then takes the leaving one away', () => {
        const world = createWorld(1, TANK);
        const { drawer, built, opacity } = fakeDrawer();
        const school = startSchool(world, drawer, pool, NONE, SIZE);
        const before = new Set(school.cast.map((member) => member.fish.id));
        // Every draw a half from here: the swap's fade takes the middle of its range
        world.random = () => 0.5;
        while (!school.frame(true)) advance(world, 1 / 60);
        const coming = school.cast.find((member) => !before.has(member.fish.id))!.fish.id;
        const leaving = [...before].find((id) => !school.cast.some((member) => member.fish.id === id))!;
        run(world, school, MIDDLE / 2);
        expect(opacity.get(coming)).toBeCloseTo(0.5, 1);
        expect(opacity.get(leaving)).toBeCloseTo(0.5, 1);
        expect(world.fish).toHaveLength(SIZE + 1);
        run(world, school, MIDDLE / 2 + 0.1);
        expect(opacity.get(coming)).toBe(1);
        expect(world.fish.some((swimmer) => swimmer.id === leaving)).toBe(false);
        expect(built.has(leaving)).toBe(false);
        expect(world.fish).toHaveLength(SIZE);
    });

    it('never swaps the fish held', () => {
        const world = createWorld(1, TANK);
        const school = startSchool(world, fakeDrawer().drawer, pool.slice(0, SIZE + 2), NONE, SIZE);
        const held = school.cast[5]!.fish.id;
        world.held = held;
        run(world, school, 600);
        expect(school.cast.some((member) => member.fish.id === held)).toBe(true);
    });

    it('never swaps the fish kept for the visitor (a link), while they hold another', () => {
        // The same world twice: the first swap's fish, then that fish kept
        const first = heldAnother();
        const before = first.school.cast.map((member) => member.fish.id);
        run(first.world, first.school, 40);
        const swapped = before.find((id) => !first.school.cast.some((member) => member.fish.id === id));
        expect(swapped).toBeDefined();
        const { world, school } = heldAnother();
        school.keep(swapped);
        let out = 0;
        run(world, school, 600, true, () => {
            if (!school.cast.some((member) => member.fish.id === swapped)) out++;
        });
        expect(out).toBe(0);
    });

    it('swaps none while the list of fish is open, and swaps again once it closes', () => {
        const world = createWorld(1, TANK);
        const school = startSchool(world, fakeDrawer().drawer, others, NONE, SIZE);
        const cast = school.cast.map((member) => member.fish.id);
        expect(run(world, school, 120, false)).toBe(0);
        expect(school.cast.map((member) => member.fish.id)).toEqual(cast);
        // Not the moment it closes: the fish just looked at would fade out under the visitor's eyes
        expect(run(world, school, 14)).toBe(0);
        expect(run(world, school, 2)).toBe(1);
    });

    it('keeps a swap that is later than the shortest wait where the list was open for a moment only', () => {
        // Seed 21 swaps first at 18 s, later than the 15 s the wait lasts once a list closes
        const world = createWorld(21, TANK);
        const school = startSchool(world, fakeDrawer().drawer, others, NONE, SIZE);
        run(world, school, 1 / 60, false);
        expect(run(world, school, 17)).toBe(0);
        expect(run(world, school, 2)).toBe(1);
    });

    it('takes each fish its width again for a new screen', () => {
        const world = createWorld(1, TANK);
        const school = startSchool(world, fakeDrawer().drawer, pool, NONE, 10);
        school.refit();
        expect(world.fish.every((swimmer) => swimmer.width === 80)).toBe(true);
    });
});

describe("the visitor's own fish, asked again during the visit", () => {
    const mine = numbered(3);
    const start = () => {
        const world = createWorld(1, TANK);
        const { drawer, built } = fakeDrawer();
        const school = startSchool(world, drawer, pool, { status: 'swimming', fish: mine }, SIZE);
        return { world, built, school };
    };

    it('swims on, marked hidden, once reports hide it', () => {
        const { world, school } = start();
        expect(school.ownStands('hidden')).toBe(false);
        expect(school.cast.filter((member) => member.hidden).map((member) => member.fish.number)).toEqual([3]);
        expect(world.fish).toHaveLength(SIZE);
    });

    it('leaves at once once removed, from the cast, the world and the drawer', () => {
        const { world, built, school } = start();
        expect(school.ownStands('removed')).toBe(true);
        expect(school.cast.some((member) => member.own)).toBe(false);
        expect(school.cast).toHaveLength(SIZE - 1);
        expect(world.fish.some((swimmer) => swimmer.id === mine.id)).toBe(false);
        expect(built.has(mine.id)).toBe(false);
    });

    it('stays as it was when the answer says nothing new, or there is no fish of their own', () => {
        const { school } = start();
        expect(school.ownStands('swimming')).toBe(false);
        expect(school.ownStands('none')).toBe(false);
        expect(school.cast.find((member) => member.own)).toMatchObject({ hidden: false });
        const world = createWorld(1, TANK);
        const theirs = startSchool(world, fakeDrawer().drawer, pool, NONE, SIZE);
        expect(theirs.ownStands('removed')).toBe(false);
        expect(theirs.cast).toHaveLength(SIZE);
    });
});

describe("the visitor's fish, made during the visit", () => {
    it('fades in first, marked as the newest, and the newest before it is marked no more', () => {
        const world = createWorld(1, TANK);
        const { drawer, built, opacity } = fakeDrawer();
        const school = startSchool(world, drawer, latest(10), NONE, 24);
        const made = numbered(10);
        school.arrive({ status: 'swimming', fish: made });
        expect(school.cast[0]).toMatchObject({ fish: made, own: true, newest: true, depth: 1 });
        expect(school.cast.filter((member) => member.newest)).toHaveLength(1);
        expect(world.fish.filter((swimmer) => swimmer.marked).map((swimmer) => swimmer.id)).toEqual([made.id]);
        expect(built.has(made.id)).toBe(true);
        school.draw();
        expect(opacity.get(made.id)).toBe(0);
        run(world, school, LONGEST + 0.1);
        expect(opacity.get(made.id)).toBe(1);
    });

    it('let go from the maker, swims where the preview swam it, whole at once', () => {
        const world = createWorld(1, TANK);
        const { drawer, opacity } = fakeDrawer();
        const school = startSchool(world, drawer, latest(10), NONE, 24);
        const made = numbered(10);
        school.arrive(
            { status: 'swimming', fish: made },
            { way: 'at', nose: 300, middle: 400, facing: 'right', speed: 0 }
        );
        const swimmer = world.fish.find(({ id }) => id === made.id)!;
        expect(swimmer).toMatchObject({ x: 300 - swimmer.width, facing: 'right', going: 0 });
        school.draw();
        expect(opacity.get(made.id)).toBe(1);
    });

    it('diving in from the surface, fades in as it goes down', () => {
        const world = createWorld(1, TANK);
        const { drawer, opacity } = fakeDrawer();
        const school = startSchool(world, drawer, latest(10), NONE, 24);
        const made = numbered(10);
        const dive = { way: 'dive', across: 0.3, took: 1.5, nose: 30, bubbles: 4 } as const;
        school.arrive({ status: 'swimming', fish: made }, { ...dive, middle: 400, facing: 'left' });
        school.draw();
        expect(opacity.get(made.id)).toBe(0);
        run(world, school, LONGEST + 0.1);
        expect(opacity.get(made.id)).toBe(1);
    });

    it('takes a fish out of a full cast as it fades in; held still, both fades end at once', () => {
        const world = createWorld(1, TANK);
        const { drawer, built, opacity } = fakeDrawer();
        const school = startSchool(world, drawer, pool, NONE, SIZE);
        school.arrive({ status: 'swimming', fish: numbered(60) });
        expect(school.cast).toHaveLength(SIZE);
        expect(world.fish).toHaveLength(SIZE + 1);
        school.settle(true);
        expect(world.fish).toHaveLength(SIZE);
        expect(built.size).toBe(SIZE);
        expect([...opacity.values()].every((seen) => seen === 1)).toBe(true);
    });

    it('never draws a fade past whole or past gone, whatever time passed since the last frame', () => {
        const world = createWorld(1, TANK);
        const { drawer, opacity } = fakeDrawer();
        const school = startSchool(world, drawer, pool, NONE, SIZE);
        const before = new Set(school.cast.map((member) => member.fish.id));
        school.arrive({ status: 'swimming', fish: numbered(60) });
        const leaving = [...before].find((id) => !school.cast.some((member) => member.fish.id === id))!;
        world.t = LONGEST * 2;
        school.draw();
        expect(opacity.get(numbered(60).id)).toBe(1);
        expect(opacity.get(leaving)).toBe(0);
    });

    it('fades each fish in its own time, within the range of a fade', () => {
        const world = createWorld(3, TANK);
        const { drawer, opacity } = fakeDrawer();
        const school = startSchool(world, drawer, pool, NONE, SIZE);
        // Each fade, from the first frame a fish shows part faded to the last
        const fading = new Map<string, { first: number; last: number }>();
        const took: number[] = [];
        run(world, school, 600, true, () => {
            for (const [id, times] of fading) {
                const shown = opacity.get(id);
                if (shown !== undefined && shown > 0 && shown < 1) times.last = world.t;
                else {
                    took.push(times.last - times.first);
                    fading.delete(id);
                }
            }
            for (const [id, shown] of opacity)
                if (shown > 0 && shown < 1 && !fading.has(id)) fading.set(id, { first: world.t, last: world.t });
        });
        expect(took.length).toBeGreaterThan(20);
        // A frame either side of the range
        expect(Math.min(...took)).toBeGreaterThanOrEqual(SHORTEST - 2 / 60);
        expect(Math.max(...took)).toBeLessThanOrEqual(LONGEST);
        expect(Math.max(...took) - Math.min(...took)).toBeGreaterThan((LONGEST - SHORTEST) / 3);
    });

    it('takes the leaving fish away at the very moment its fade is whole, not a frame later', () => {
        const world = createWorld(1, TANK);
        const school = startSchool(world, fakeDrawer().drawer, pool, NONE, SIZE);
        // Every draw a half from here: the fade takes the middle of its range
        world.random = () => 0.5;
        school.arrive({ status: 'swimming', fish: numbered(60) });
        expect(world.fish).toHaveLength(SIZE + 1);
        // The fade began at 0 s: 1.2 s on, it is whole
        world.t = MIDDLE;
        school.frame(true);
        expect(world.fish).toHaveLength(SIZE);
    });

    it("swims once, as theirs, when it swam already as anyone's: made in another tab, found by the cookie", () => {
        const world = createWorld(1, TANK);
        const { drawer, built } = fakeDrawer();
        const school = startSchool(world, drawer, latest(10), NONE, 24);
        const found = numbered(4);
        school.arrive({ status: 'swimming', fish: found });
        expect(school.cast.filter((member) => member.fish.id === found.id)).toEqual([
            expect.objectContaining({ own: true, newest: false, depth: 1 })
        ]);
        expect(school.cast[0]?.fish).toEqual(found);
        expect(school.cast).toHaveLength(10);
        expect(world.fish.filter((swimmer) => swimmer.id === found.id)).toHaveLength(1);
        expect(built.has(found.id)).toBe(true);
    });

    it('takes the fish that was theirs out at once: another tab made a new one since, the cookie changed', () => {
        const world = createWorld(1, TANK);
        const { drawer, built } = fakeDrawer();
        const before = numbered(3);
        const school = startSchool(world, drawer, pool, { status: 'swimming', fish: before }, SIZE);
        const made = numbered(60);
        school.arrive({ status: 'swimming', fish: made });
        expect(school.cast.filter((member) => member.own).map((member) => member.fish)).toEqual([made]);
        expect(school.cast.some((member) => member.fish.id === before.id)).toBe(false);
        expect(world.fish.some((swimmer) => swimmer.id === before.id)).toBe(false);
        expect(built.has(before.id)).toBe(false);
        expect(school.cast).toHaveLength(SIZE);
    });

    it("swims once, as theirs, when a swap took it out as anyone's and it still fades out", () => {
        const world = createWorld(1, TANK);
        const { drawer, built } = fakeDrawer();
        const school = startSchool(world, drawer, pool.slice(0, SIZE + 2), NONE, SIZE);
        const before = new Set(school.cast.map((member) => member.fish.id));
        while (!school.frame(true)) advance(world, 1 / 60);
        const swapped = [...before].find((id) => !school.cast.some((member) => member.fish.id === id))!;
        run(world, school, SHORTEST / 2);
        school.arrive({ status: 'swimming', fish: pool.find(({ id }) => id === swapped)! });
        expect(world.fish.filter((swimmer) => swimmer.id === swapped)).toHaveLength(1);
        run(world, school, LONGEST);
        expect(world.fish.filter((swimmer) => swimmer.id === swapped)).toHaveLength(1);
        expect(built.has(swapped)).toBe(true);
    });

    it('never swaps back in the fish it pushed out while that one still fades out', () => {
        // Four fish, all swimming: once it comes in, the fish fading out is the only one a swap could bring. Arriving
        // every half of the shortest fade, one arrival falls within a fade of the next swap, whenever that comes.
        for (let at = 20; at < 42; at += SHORTEST / 2) {
            const world = createWorld(1, TANK);
            const { drawer, built } = fakeDrawer();
            const school = startSchool(world, drawer, latest(4), NONE, 4);
            run(world, school, at);
            school.arrive({ status: 'swimming', fish: numbered(9) });
            let twice = false;
            run(world, school, 25, true, () => {
                const ids = world.fish.map((swimmer) => swimmer.id);
                twice ||= new Set(ids).size < ids.length;
            });
            expect(twice).toBe(false);
            // A swap may still fade at the end of the run: counted once it is done
            school.settle(true);
            expect(world.fish).toHaveLength(4);
            expect(built.size).toBe(4);
        }
    });
});

/** A school of all fish but two: a swap brings in one of the two or three not swimming, so any fish soon comes back. */
function crowded() {
    const world = createWorld(1, TANK);
    const { drawer, built, opacity } = fakeDrawer();
    const school = startSchool(world, drawer, pool.slice(0, SIZE + 2), NONE, SIZE);
    return { world, built, opacity, school };
}

/** Whether this fish is in the cast. */
const swims = (school: ReturnType<typeof startSchool>, id: string) =>
    school.cast.some((member) => member.fish.id === id);

/** Runs for `seconds`, a frame at a time: whether this fish swam in any frame. */
function swamIn(
    world: ReturnType<typeof createWorld>,
    school: ReturnType<typeof startSchool>,
    id: string,
    seconds: number
): boolean {
    let found = false;
    run(world, school, seconds, true, () => (found ||= swims(school, id)));
    return found;
}

describe('the first cast coming in as the page arrives', () => {
    /** Each fish of a cast of 10 its own way and time: the first past a wall at once, the second falling from the sky
     * at 1 s, the third up from the floor at 2 s, the fourth out of the water at 3 s; the rest there at once. */
    const WAYS = [
        { at: 0, from: { way: 'in', middle: 400, facing: 'right', beyond: 30, after: 1 } },
        {
            at: 1,
            from: {
                way: 'fall',
                middle: 400,
                facing: 'left',
                across: 0.5,
                took: 1,
                nose: 30,
                bubbles: 3,
                height: 100,
                fell: 0.8
            }
        },
        { at: 2, from: { way: 'rise', middle: 400, facing: 'right', across: 0.3, took: 2, nose: 20 } },
        { at: 3 }
    ] as const;
    const entrance = (_member: unknown, index: number) => WAYS[index];
    const start = () => {
        const world = createWorld(1, TANK);
        const fake = fakeDrawer();
        const school = startSchool(world, fake.drawer, pool, NONE, 10, { entrance });
        const ids = school.cast.map((member) => member.fish.id);
        const inWorld = () => world.fish.map((fish) => fish.id);
        return { world, school, ids, inWorld, ...fake };
    };

    it('lets each fish in at its time, past a wall at once, the rest there from the start', () => {
        const { world, school, ids, inWorld } = start();
        expect(new Set(inWorld())).toEqual(new Set([ids[0], ...ids.slice(4)]));
        run(world, school, 1.05);
        expect(inWorld()).toContain(ids[1]);
        expect(inWorld()).not.toContain(ids[2]);
        run(world, school, 2.05);
        expect(inWorld()).toEqual(expect.arrayContaining(ids));
    });

    it('brings a fish falling from the sky whole, and fades in one rising from the floor or out of the water', () => {
        const { world, school, ids, opacity } = start();
        run(world, school, 2.5);
        expect(opacity.get(ids[1]!)).toBe(1);
        expect(opacity.get(ids[2]!)).toBeGreaterThan(0);
        expect(opacity.get(ids[2]!)).toBeLessThan(1);
        run(world, school, 0.55);
        expect(opacity.get(ids[3]!)).toBeLessThan(0.1);
        run(world, school, LONGEST);
        expect(opacity.get(ids[3]!)).toBe(1);
    });

    it('says a fish swims in sight once it is past the wall, done falling or rising, and faded in', () => {
        const { world, school, ids } = start();
        const seen = () => ids.slice(0, 4).map((id) => school.inSight(id));
        expect(seen()).toEqual([false, false, false, false]);
        expect(school.inSight(ids[4]!)).toBe(true);
        let cameIn = Number.NaN;
        run(world, school, 12, true, () => {
            if (Number.isNaN(cameIn) && school.inSight(ids[0]!)) cameIn = world.t;
        });
        // Past the wall a second after it starts, then across the margin to the wall
        expect(cameIn).toBeGreaterThan(1);
        expect(seen()).toEqual([true, true, true, true]);
    });

    it('says a fish out of the cast is not in sight', () => {
        const world = createWorld(1, TANK);
        const school = startSchool(world, fakeDrawer().drawer, pool, NONE, SIZE);
        const [first] = school.cast;
        expect(school.inSight(first!.fish.id)).toBe(true);
        school.leave(first!.fish.id);
        expect(school.inSight(first!.fish.id)).toBe(false);
        expect(school.inSight('nobody')).toBe(false);
    });

    it('brings a linked fish first, even one the list leaves out', () => {
        const world = createWorld(1, TANK);
        const linked = { ...numbered(200), number: 5 };
        const school = startSchool(world, fakeDrawer().drawer, latest(60), NONE, SIZE, { linked });
        expect(school.cast[0]?.fish).toEqual(linked);
        expect(school.inSight(linked.id)).toBe(true);
    });

    it('held still, has every fish in at once, whole', () => {
        const { school, ids, inWorld, opacity } = start();
        school.settle(true);
        expect(inWorld()).toEqual(expect.arrayContaining(ids));
        for (const id of ids) expect(opacity.get(id)).toBe(1);
    });

    it('never lets in a fish that left the cast before its time', () => {
        const { world, school, ids, inWorld, built } = start();
        expect(school.leave(ids[3]!)).toBe(true);
        run(world, school, 3.5);
        expect(inWorld()).not.toContain(ids[3]);
        expect(built.has(ids[3]!)).toBe(false);
        expect(school.cast).toHaveLength(9);
    });
});

describe('fish that must not come back this visit', () => {
    it('a fish gone leaves at once, from the cast, the world and the drawer, and no swap brings it back', () => {
        const { world, built, school } = crowded();
        const gone = school.cast[5]!.fish.id;
        expect(school.leave(gone)).toBe(true);
        expect(school.cast).toHaveLength(SIZE - 1);
        expect(world.fish.some((swimmer) => swimmer.id === gone)).toBe(false);
        expect(built.has(gone)).toBe(false);
        expect(swamIn(world, school, gone, 300)).toBe(false);
    });

    it('a fish gone that is not swimming never comes in, and the cast stays whole', () => {
        const { world, school } = crowded();
        const waiting = pool.slice(0, SIZE + 2).find(({ id }) => !swims(school, id))!.id;
        expect(school.leave(waiting)).toBe(false);
        expect(school.cast).toHaveLength(SIZE);
        expect(swamIn(world, school, waiting, 300)).toBe(false);
    });

    it('a fish that fades out after a swap leaves at once, and the cast stays whole', () => {
        const { world, built, school } = crowded();
        const before = new Set(school.cast.map((member) => member.fish.id));
        while (!school.frame(true)) advance(world, 1 / 60);
        const leaving = [...before].find((id) => !swims(school, id))!;
        const cast = school.cast.map((member) => member.fish.id);
        expect(school.leave(leaving)).toBe(false);
        expect(school.cast.map((member) => member.fish.id)).toEqual(cast);
        expect(world.fish.some((swimmer) => swimmer.id === leaving)).toBe(false);
        expect(built.has(leaving)).toBe(false);
    });

    it('a fish reported swims on, but once a swap takes it out it does not come back', () => {
        const { world, school } = crowded();
        const reported = school.cast[5]!.fish.id;
        school.keepOut(reported);
        expect(swims(school, reported)).toBe(true);
        for (let second = 0; swims(school, reported) && second < 3600; second++) run(world, school, 1);
        expect(swims(school, reported)).toBe(false);
        expect(swamIn(world, school, reported, 300)).toBe(false);
    });

    it('a fish reported, swapped out, then brought back by its link, is still marked reported', () => {
        const { world, school } = crowded();
        const reported = school.cast[5]!.fish;
        expect(school.reported(reported.id)).toBe(false);
        school.keepOut(reported.id);
        expect(school.reported(reported.id)).toBe(true);
        for (let second = 0; swims(school, reported.id) && second < 3600; second++) run(world, school, 1);
        expect(swims(school, reported.id)).toBe(false);
        run(world, school, LONGEST);
        expect(school.bring(reported)).toMatchObject({ fish: reported, reported: true });
    });
});

describe('a tank held still', () => {
    it('ends a swap at once: the leaving fish gone, the coming one whole', () => {
        const { world, built, opacity, school } = crowded();
        const before = new Set(school.cast.map((member) => member.fish.id));
        while (!school.frame(true)) advance(world, 1 / 60);
        const leaving = [...before].find((id) => !swims(school, id))!;
        expect(world.fish).toHaveLength(SIZE + 1);
        school.settle(true);
        expect(world.fish).toHaveLength(SIZE);
        expect(built.has(leaving)).toBe(false);
        expect([...opacity.values()].every((seen) => seen === 1)).toBe(true);
    });
});

/** Ways that send every fish swapped out by `exit`, and bring every one swapped in a second on, fading in where it
 * swims; the fish each was asked for. */
function waysOf(world: ReturnType<typeof createWorld>, exit: Exit) {
    const asked = { coming: [] as string[], leaving: [] as string[] };
    const ways: Ways = {
        highest: () => 0,
        coming(member) {
            asked.coming.push(member.fish.id);
            return { at: world.t + 1 };
        },
        leaving(swimmer) {
            asked.leaving.push(swimmer.id);
            return exit;
        }
    };
    return { ways, asked };
}

/** A full school with these ways, run to its first swap: the fish leaving and the one coming. */
function firstSwap(exit: Exit) {
    const world = createWorld(1, TANK);
    const fake = fakeDrawer();
    const { ways, asked } = waysOf(world, exit);
    const school = startSchool(world, fake.drawer, pool, NONE, SIZE, { ways });
    const before = new Set(school.cast.map((member) => member.fish.id));
    while (!school.frame(true)) advance(world, 1 / 60);
    const coming = school.cast.find((member) => !before.has(member.fish.id))!.fish.id;
    const leaving = [...before].find((id) => !school.cast.some((member) => member.fish.id === id))!;
    const swimmer = () => world.fish.find(({ id }) => id === leaving);
    return { world, school, ...fake, asked, coming, leaving, swimmer };
}

describe('fish coming and going their ways', () => {
    it('asks the ways for each swap: the fish swapped in comes when its time comes, in the cast at once', () => {
        const { world, school, opacity, asked, coming, leaving } = firstSwap({ way: 'fade' });
        expect(asked).toEqual({ coming: [coming], leaving: [leaving] });
        expect(world.fish.some(({ id }) => id === coming)).toBe(false);
        run(world, school, 0.9);
        expect(world.fish.some(({ id }) => id === coming)).toBe(false);
        run(world, school, 0.2);
        expect(opacity.get(coming)).toBeLessThan(0.2);
        run(world, school, LONGEST);
        expect(opacity.get(coming)).toBe(1);
    });

    it('lets a fish leaving past a wall swim out whole, and takes it away once it is out', () => {
        const { world, school, opacity, built, leaving, swimmer } = firstSwap({ way: 'side', beyond: 30 });
        // Near the right wall, facing it and leaving by it: out in a few seconds
        Object.assign(swimmer()!, {
            x: TANK.right - 150,
            facing: 'right',
            turn: undefined,
            exit: { way: 'side', toward: 'right', beyond: 30 }
        });
        const since = world.t;
        let seen = 0;
        while (swimmer()) {
            expect(opacity.get(leaving)).toBe(1);
            seen = swimmer()!.x;
            run(world, school, 1 / 60);
        }
        expect(seen).toBeGreaterThan(TANK.right);
        expect(built.has(leaving)).toBe(false);
        expect(world.t - since).toBeLessThan(OUT_MOST);
    });

    it('fades a fish leaving up or down out in the time its way takes', () => {
        const { world, school, opacity, leaving, swimmer } = firstSwap({ way: 'up', took: 2, nose: 20 });
        expect(swimmer()!.exit).toMatchObject({ way: 'up', took: 2 });
        run(world, school, 1);
        expect(opacity.get(leaving)).toBeCloseTo(0.5, 1);
        run(world, school, 1.05);
        expect(swimmer()).toBeUndefined();
    });

    it('fades a fish still in sight OUT_MOST seconds after it started out past a wall where it is', () => {
        // So far out that it never is
        const { world, school, opacity, leaving, swimmer } = firstSwap({ way: 'side', beyond: 1e6 });
        // Every draw a half from here: the fade takes the middle of its range
        world.random = () => 0.5;
        run(world, school, OUT_MOST - 0.1);
        expect(opacity.get(leaving)).toBe(1);
        expect(isOut(world, swimmer()!)).toBe(false);
        run(world, school, 0.1 + MIDDLE / 2);
        expect(opacity.get(leaving)).toBeCloseTo(0.5, 1);
        run(world, school, MIDDLE / 2 + 0.1);
        expect(swimmer()).toBeUndefined();
    });

    it("sends the fish making room for the visitor's own out its way too", () => {
        const world = createWorld(1, TANK);
        const { ways, asked } = waysOf(world, { way: 'down', took: 2, nose: 15 });
        const school = startSchool(world, fakeDrawer().drawer, pool, NONE, SIZE, { ways });
        school.arrive({ status: 'swimming', fish: numbered(60) });
        expect(asked.leaving).toHaveLength(1);
        expect(world.fish.find(({ id }) => id === asked.leaving[0])?.exit).toMatchObject({ way: 'down' });
        // Its own way in is the maker's: not asked
        expect(asked.coming).toEqual([]);
    });

    it('held still, ends every way at once: those leaving gone, those coming whole', () => {
        const { world, school, opacity, built, coming, leaving } = firstSwap({ way: 'side', beyond: 30 });
        school.settle(true);
        expect(built.has(leaving)).toBe(false);
        expect(world.fish.some(({ id }) => id === coming)).toBe(true);
        expect(opacity.get(coming)).toBe(1);
    });
});

describe('a fish found by its link', () => {
    it('comes in first, in sight soon, as a full cast makes room by its way', () => {
        const world = createWorld(1, TANK);
        const firsts: (string | undefined)[] = [];
        const { ways, asked } = waysOf(world, { way: 'up', took: 2, nose: 20 });
        const school = startSchool(world, fakeDrawer().drawer, pool, NONE, SIZE, {
            ways: { ...ways, coming: (member, first) => (firsts.push(first), ways.coming(member)) }
        });
        const found = numbered(500);
        const member = school.bring(found);
        expect(school.cast[0]).toBe(member);
        expect(member).toMatchObject({ fish: found, depth: 1 });
        expect(school.cast).toHaveLength(SIZE);
        expect(firsts).toEqual(['linked']);
        expect(world.fish.find(({ id }) => id === asked.leaving[0])?.exit).toMatchObject({ way: 'up' });
        expect(school.inSight(found.id)).toBe(false);
        run(world, school, 1 + LONGEST + 0.1);
        expect(school.inSight(found.id)).toBe(true);
    });

    it("held still, starts clear of the words, as the visitor's own and the owner's; another starts anywhere", () => {
        const middle = 500;
        const over = { sought: 0, others: 0 };
        for (let seed = 1; seed <= 24; seed++) {
            const world = createWorld(seed, TANK);
            const { ways } = waysOf(world, { way: 'fade' });
            const [linked, found, mine] = [numbered(500), numbered(501), numbered(502)];
            const school = startSchool(world, fakeDrawer().drawer, pool, { status: 'swimming', fish: mine }, SIZE, {
                ways: { ...ways, highest: () => middle },
                linked
            });
            // The linked fish makes room for no other, as on the page
            school.keep(linked.id);
            school.bring(found);
            settleWorld(world);
            school.settle(true);
            const sought = new Set([linked, found, mine, OWNERS].map(({ id }) => id));
            const swimming = world.fish.filter(({ id }) => sought.has(id));
            expect(swimming).toHaveLength(4);
            for (const { id, line, height } of world.fish)
                if (line + height / 2 < middle - 1e-6) over[sought.has(id) ? 'sought' : 'others'] += 1;
        }
        expect(over.sought).toBe(0);
        expect(over.others).toBeGreaterThan(50);
    });

    it('held still, both at once: the fish found in sight, the one making room gone', () => {
        const world = createWorld(1, TANK);
        const { ways, asked } = waysOf(world, { way: 'up', took: 2, nose: 20 });
        const { drawer, built } = fakeDrawer();
        const school = startSchool(world, drawer, pool, NONE, SIZE, { ways });
        const found = numbered(500);
        school.bring(found);
        settleWorld(world);
        school.settle(true);
        expect(school.inSight(found.id)).toBe(true);
        expect(built.has(asked.leaving[0]!)).toBe(false);
    });

    it('swimming already, stays: the same member, nobody leaves', () => {
        const world = createWorld(1, TANK);
        const school = startSchool(world, fakeDrawer().drawer, pool, NONE, SIZE);
        const swimming = school.cast[7]!;
        const cast = [...school.cast];
        expect(school.bring(swimming.fish)).toBe(swimming);
        expect(school.cast).toEqual(cast);
    });

    it('still on its way out from a swap, is gone at once and comes back, once in the world', () => {
        const { world, school, leaving } = firstSwap({ way: 'side', beyond: 30 });
        const fish = pool.find(({ id }) => id === leaving)!;
        school.bring(fish);
        expect(world.fish.filter(({ id }) => id === leaving)).toHaveLength(0);
        run(world, school, 1.1);
        expect(world.fish.filter(({ id }) => id === leaving)).toHaveLength(1);
        expect(school.cast[0]?.fish.id).toBe(leaving);
    });
});

/** A school from this list, the owner's fish coming `ownersFrom` seconds from now at the soonest, and a clock of
 * its visits: when it came into the cast and when it left, in seconds, over a run. */
function visited(seed: number, list = pool, { me = NONE, ownersFrom = 0, still = false } = {}) {
    const world = createWorld(seed, TANK);
    const { ways, asked } = waysOf(world, { way: 'fade' });
    const firsts: (string | undefined)[] = [];
    const school = startSchool(world, fakeDrawer().drawer, list, me, SIZE, {
        ways: {
            ...ways,
            coming(member, first) {
                if (member.fish.id === OWNERS.id) firsts.push(first);
                return ways.coming(member, first);
            }
        },
        ownersFrom: still ? undefined : ownersFrom
    });
    const swimsNow = () => school.cast.some(({ fish }) => fish.id === OWNERS.id);
    const watch = (seconds: number, swapping = true) => {
        const came: number[] = [];
        const left: number[] = [];
        let before = swimsNow();
        const each = () => {
            const now = swimsNow();
            if (now !== before) (now ? came : left).push(world.t);
            before = now;
        };
        // At the world's own step: visits last minutes
        run(world, school, seconds, swapping, each, STEP);
        return { came, left };
    };
    return { world, school, swimsNow, watch, asked, firsts };
}

describe("the owner's fish, #0, coming and going at times of its own", () => {
    it('comes 5 to 25 seconds after the start, never at the same time twice, in the place of another', () => {
        const times = Array.from({ length: 12 }, (_, seed) => {
            const { school, swimsNow, watch, firsts } = visited(seed);
            expect(swimsNow()).toBe(false);
            const [came = Number.NaN] = watch(VISITS.first[1] + 0.1).came;
            expect(came).toBeGreaterThanOrEqual(5);
            expect(came).toBeLessThan(25.1);
            expect(school.cast).toHaveLength(SIZE);
            expect(school.cast.find(({ fish }) => fish.id === OWNERS.id)).toMatchObject({ depth: 1, own: false });
            // In sight soon, as a fish that comes in alone
            expect(firsts).toEqual(['own']);
            return came;
        });
        expect(new Set(times).size).toBe(times.length);
        expect(Math.max(...times) - Math.min(...times)).toBeGreaterThan(8);
    });

    it('waits for the page to arrive first', () => {
        const [came = 0] = visited(1, pool, { ownersFrom: 6 }).watch(31.1).came;
        expect(came - visited(1).watch(31.1).came[0]!).toBeCloseTo(6, 1);
    });

    it('stays a minute or two, leaves for a fish that waits, and comes back, over and over', () => {
        const { school, watch } = visited(3);
        const { came, left } = watch(1500);
        expect(came.length).toBeGreaterThanOrEqual(4);
        for (const [visit, at] of left.entries()) {
            const stay = at - came[visit]!;
            expect(stay).toBeGreaterThanOrEqual(60);
            expect(stay).toBeLessThan(120.1);
            const back = came[visit + 1];
            if (back === undefined) continue;
            expect(back - at).toBeGreaterThanOrEqual(90);
            expect(back - at).toBeLessThan(240.1);
        }
        expect(school.cast).toHaveLength(SIZE);
    });

    it('says the cast changed as it comes and as it leaves, for the count and the names', () => {
        const { world, school, swimsNow } = visited(3);
        const said: boolean[] = [];
        for (let before = swimsNow(); said.length < 2;) {
            advance(world, STEP);
            const changed = school.frame(true);
            if (swimsNow() !== before) said.push(changed);
            before = swimsNow();
        }
        expect(said).toEqual([true, true]);
    });

    it('joins a tank with room, and stays while no other fish waits for its place', () => {
        const { school, watch, swimsNow } = visited(1, latest(8));
        expect(school.cast).toHaveLength(7);
        const { came, left } = watch(700);
        expect(came).toHaveLength(1);
        expect(left).toEqual([]);
        expect(school.cast).toHaveLength(8);
        expect(swimsNow()).toBe(true);
    });

    it('is there from the start where no other swims, and in a tank held still', () => {
        expect(visited(1, [OWNERS]).swimsNow()).toBe(true);
        expect(visited(1, pool, { still: true }).swimsNow()).toBe(true);
    });

    it("swims from the start and for good as the visitor's own", () => {
        const { school, watch } = visited(1, pool, { me: { status: 'swimming', fish: OWNERS } });
        expect(school.cast[0]).toMatchObject({ own: true, fish: { number: 0 } });
        expect(watch(700)).toEqual({ came: [], left: [] });
    });

    it.each(['held', 'kept'])('never leaves while the visitor looks at it: %s', (how) => {
        const { world, school, watch } = visited(1);
        watch(26);
        if (how === 'held') world.held = OWNERS.id;
        else school.keep(OWNERS.id);
        expect(watch(700).left).toEqual([]);
        // Let go, it leaves at the end of a stay, not at once
        world.held = undefined;
        school.keep(undefined);
        expect(watch(121).left).toHaveLength(1);
    });

    it('neither comes nor goes while the list of fish is open, nor the moment it closes', () => {
        const { watch } = visited(1);
        expect(watch(60, false)).toEqual({ came: [], left: [] });
        expect(watch(4.9)).toEqual({ came: [], left: [] });
        expect(watch(0.2).came).toHaveLength(1);
        expect(watch(300, false).left).toEqual([]);
        expect(watch(4.9).left).toEqual([]);
        expect(watch(0.2).left).toHaveLength(1);
    });

    it('keeps no trail of gold for later in a tank held still, on its way in or in already; goes on with it else', () => {
        for (const [still, inAlready] of [
            [true, false],
            [true, true],
            [false, false],
            [false, true]
        ] as const) {
            const { world, school } = visited(1);
            school.bring(OWNERS);
            const king = () => world.fish.find(({ id }) => id === OWNERS.id);
            // In 1.1 s at most, as the test above
            if (inAlready) run(world, school, 1.1);
            expect(king() !== undefined).toBe(inAlready);
            // As the page does on the click that ends the arrival early (tank.ts)
            settleWorld(world);
            school.settle(still);
            if (still) expect(king()!.fanfare).toBe(0);
            else expect(king()!.fanfare).toBeGreaterThan(0);
        }
    });

    it('found by the visitor while it is away, stays as long as on a visit of its own', () => {
        const { world, school, watch } = visited(1);
        school.bring(OWNERS);
        const since = world.t;
        const [left = 0] = watch(121).left;
        expect(left - since).toBeGreaterThanOrEqual(60);
    });

    it('comes in its own time all the same when the visitor finds another fish', () => {
        const { school, watch } = visited(1);
        school.bring(pool[40]!);
        const [came = Number.NaN] = watch(VISITS.first[1] + 0.1).came;
        expect(came).toBeLessThanOrEqual(VISITS.first[1]);
    });

    it('reported by the visitor, leaves at the end of its stay and never comes back', () => {
        const { school, watch } = visited(1);
        const [arrived = 0] = watch(26).came;
        school.keepOut(OWNERS.id);
        const { came, left } = watch(VISITS.stay[1] + 2 * VISITS.away[1]);
        expect(left).toHaveLength(1);
        expect(left[0]! - arrived).toBeGreaterThanOrEqual(VISITS.stay[0]);
        expect(came).toEqual([]);
    });
});

/** A full tank of ordinary fish, #1 to #59, whose list is asked again: what it hears, then who came in and when, and
 * whose name was shown. */
function heard(seed: number, me = NONE, list = others, size = 24) {
    const world = createWorld(seed, TANK);
    const { drawer, introduced, named } = fakeDrawer();
    const school = startSchool(world, drawer, list, me, size);
    const ids = () => school.cast.map(({ fish }) => fish.id);
    const watch = (seconds: number, swapping = true) => {
        const came: { number: number; at: number }[] = [];
        let before = ids();
        run(world, school, seconds, swapping, () => {
            for (const { fish } of school.cast)
                if (!before.includes(fish.id)) came.push({ number: fish.number, at: world.t });
            before = ids();
        });
        return came;
    };
    const newest = () => school.cast.filter((member) => member.newest).map(({ fish }) => fish.number);
    return { world, school, introduced, named, ids, watch, newest };
}

/** A list of every fish that swims in a tank of SIZE but two: a swap would soon bring back one that may come. */
const few = ordinary(SIZE + 2);

/** This list without these numbers. */
const less = (numbers: number[], list = others) => list.filter(({ number }) => !numbers.includes(number));

describe('the list asked again: the fish made since', () => {
    it('come in one after the other, the last three, each named once in sight, the newest marked', () => {
        const { world, school, introduced, watch } = heard(1);
        const since = world.t;
        expect(school.hear(ordinary(64))).toBe(false);
        expect(school.cast.some(({ fish }) => fish.number > 59)).toBe(false);
        // #60 and #61 wait for a swap, which may bring one meanwhile
        const came = watch(3 * MADE.wait[1] + LONGEST).filter(({ number }) => number > 61);
        expect(came.map(({ number }) => number)).toEqual([62, 63, 64]);
        for (const [i, { at }] of came.entries()) {
            const waited = at - (came[i - 1]?.at ?? since);
            expect(waited).toBeGreaterThanOrEqual(MADE.wait[0]);
            expect(waited).toBeLessThanOrEqual(MADE.wait[1] + 0.1);
        }
        expect(introduced).toEqual([62, 63, 64].map((n) => numbered(n).id));
        expect(school.cast).toHaveLength(24);
        expect(school.cast.filter(({ newest }) => newest).map(({ fish }) => fish.number)).toEqual([64]);
        expect(world.fish.filter(({ marked }) => marked).map(({ id }) => id)).toEqual([numbered(64).id]);
    });

    it('come in once, however often the list is asked, and wait while the list is open', () => {
        const { school, introduced, watch } = heard(2);
        school.hear(ordinary(60));
        expect(watch(20, false)).toEqual([]);
        school.hear(ordinary(60));
        expect(watch(MADE.wait[1] + LONGEST).filter(({ number }) => number > 59)).toHaveLength(1);
        school.hear(ordinary(60));
        expect(watch(MADE.wait[1] + LONGEST).filter(({ number }) => number > 59)).toEqual([]);
        expect(introduced).toEqual([numbered(60).id]);
    });

    it("come after the fish the link names and the visitor's own, before the others", () => {
        const { school, ids, watch } = heard(5, { status: 'swimming', fish: numbered(3) });
        const found = others.find(({ id }) => !ids().includes(id))!;
        school.bring(found);
        school.keep(found.id);
        school.hear(ordinary(60));
        watch(MADE.wait[1] + 0.1);
        expect(school.cast.slice(0, 3).map(({ fish }) => fish.number)).toEqual([found.number, 3, 60]);
    });

    it('swim on until their name has shown, however few others there are to go', () => {
        for (let seed = 1; seed <= 24; seed++) {
            const { world, school, named, ids } = heard(seed, NONE, others, 4);
            const until = new Map<string, number>();
            const left = new Map<string, number>();
            school.hear(ordinary(62));
            let before = ids();
            run(world, school, 60, true, () => {
                for (const [id, seconds] of named) if (!until.has(id)) until.set(id, world.t + seconds);
                for (const id of before) if (!ids().includes(id)) left.set(id, world.t);
                before = ids();
            });
            expect(until.size).toBe(3);
            for (const [id, end] of until) expect(left.get(id) ?? Infinity).toBeGreaterThanOrEqual(end - 0.05);
        }
    });

    it('found by the visitor meanwhile and still on its way out, one is in the water once only', () => {
        const world = createWorld(7, TANK);
        const { ways } = waysOf(world, { way: 'side', beyond: 30 });
        const school = startSchool(world, fakeDrawer().drawer, others, NONE, 24, { ways });
        const { id } = numbered(60);
        const times = () => world.fish.filter((swimmer) => swimmer.id === id).length;
        school.bring(numbered(60));
        run(world, school, 1.1);
        while (school.cast.some(({ fish }) => fish.id === id)) run(world, school, STEP);
        expect(times()).toBe(1);
        // The shortest wait: due while it still swims out
        world.random = () => 0;
        school.hear(ordinary(60));
        const seen: number[] = [];
        run(world, school, MADE.wait[0] + 2, true, () => seen.push(times()));
        expect(seen[0]).toBe(1);
        expect(Math.max(...seen)).toBe(1);
    });

    it('past the last three, fill the places left one by one, nobody leaving for them', () => {
        const { school, watch } = heard(8, NONE, ordinary(12));
        school.hear(ordinary(18));
        watch(3 * MADE.wait[1]);
        expect(school.cast.length).toBeGreaterThanOrEqual(15);
        watch(4 * SWAP_WAIT[1]);
        expect(school.cast.map(({ fish }) => fish.number).toSorted((a, b) => a - b)).toEqual(
            Array.from({ length: 18 }, (_, i) => i + 1)
        );
    });

    it('wait on when another list comes before their turn', () => {
        const { school, watch } = heard(9);
        school.hear(ordinary(62));
        school.hear(ordinary(62));
        expect(watch(3 * MADE.wait[1] + 1).flatMap(({ number }) => (number > 59 ? [number] : []))).toEqual([
            60, 61, 62
        ]);
    });

    it('do not come once the list holds them no more, hidden before their turn', () => {
        const { school, watch } = heard(3);
        school.hear(ordinary(60));
        school.hear([numbered(61), ...ordinary(59)]);
        expect(watch(40).filter(({ number }) => number > 59)).toEqual([{ number: 61, at: expect.any(Number) }]);
    });

    it('do not come in for the visitor whose own fish they are: it swims already', () => {
        const { school, introduced, watch } = heard(4);
        school.arrive({ status: 'swimming', fish: numbered(60) });
        school.hear(ordinary(60));
        expect(watch(20).filter(({ number }) => number > 59)).toEqual([]);
        expect(introduced).toEqual([]);
    });

    it('nor once theirs was removed, before its turn', () => {
        const { school, ids, watch } = heard(4);
        school.hear(ordinary(60));
        school.arrive({ status: 'swimming', fish: numbered(60) });
        school.ownStands('removed');
        expect(ids()).not.toContain(numbered(60).id);
        expect(watch(MADE.wait[1] + 1).filter(({ number }) => number > 59)).toEqual([]);
    });

    it('nor when a list kept from before their fish was removed still holds it', () => {
        const { school, watch } = heard(4);
        school.arrive({ status: 'swimming', fish: numbered(60) });
        school.ownStands('removed');
        school.hear(ordinary(60));
        expect(watch(MADE.wait[1] + 1).filter(({ number }) => number > 59)).toEqual([]);
    });
});

/** This fish with a link. */
const linked = (fish: Fish) => ({ ...fish, links: { github: 'nemo' } });

describe('a fish still fading in', () => {
    it('is sent out by none, nor by a newer list: no fish jumps from half there to whole', () => {
        for (let seed = 1; seed <= 12; seed++) {
            const world = createWorld(seed, TANK);
            const { drawer, opacity } = fakeDrawer();
            const school = startSchool(world, drawer, few, NONE, 5);
            let before = new Map<string, number>();
            let most = 0;
            const watch = (seconds: number) =>
                run(world, school, seconds, true, () => {
                    for (const [id, seen] of opacity) most = Math.max(most, Math.abs(seen - (before.get(id) ?? 0)));
                    before = new Map(opacity);
                });
            before = new Map(world.fish.map(({ id }) => [id, 1]));
            for (let last = SIZE + 3; last < SIZE + 24; last += 3) {
                school.hear(ordinary(last));
                watch(MADE.wait[1] + 0.3);
                const coming = [...opacity].find(([, seen]) => seen > 0 && seen < 0.5)?.[0];
                school.hear(ordinary(last).filter(({ id }) => id !== coming));
                watch(1);
            }
            expect(most, `seed ${seed}`).toBeLessThan(0.1);
        }
    });
});

describe('the list asked again: a fish it holds no more', () => {
    it('goes, another in its place, and no swap brings it back', () => {
        const { school, ids, watch } = heard(1, NONE, few, SIZE);
        const { fish } = school.cast.find(({ fish: { number }, newest }) => number > 1 && !newest)!;
        expect(school.hear(less([fish.number], few))).toBe(true);
        expect(ids()).not.toContain(fish.id);
        expect(school.cast).toHaveLength(SIZE);
        expect(watch(300).some(({ number }) => number === fish.number)).toBe(false);
    });

    it('leaves its place empty when none waits', () => {
        const { school } = heard(1, NONE, ordinary(12));
        school.hear(less([5], ordinary(12)));
        expect(school.cast).toHaveLength(11);
    });

    it("stays while the visitor looks at it, or when it is their own; so does the owner's", () => {
        const me: Me = { status: 'swimming', fish: numbered(20) };
        const { world, school, ids } = heard(1, me, [...ordinary(10), OWNERS]);
        world.held = numbered(5).id;
        school.keep(numbered(6).id);
        expect(school.hear(less([4, 5, 6, 20], [...ordinary(10)]))).toBe(true);
        expect(ids()).toEqual(expect.arrayContaining([numbered(5).id, numbered(6).id, numbered(20).id, OWNERS.id]));
        expect(ids()).not.toContain(numbered(4).id);
    });

    it('stays when it is older than a full list goes, or newer than any list held', () => {
        const { school, ids } = heard(1, NONE, ordinary(20));
        school.bring(numbered(90));
        const before = ids();
        expect(school.hear([...latest(LIST_SIZE, 75), OWNERS])).toBe(false);
        expect(ids()).toEqual(before);
    });

    it('goes too as the oldest or the last of a tank whose list holds every fish', () => {
        const { school, ids } = heard(1, NONE, ordinary(12));
        expect(school.hear(less([1], ordinary(12)))).toBe(true);
        expect(ids()).not.toContain(numbered(1).id);
        expect(school.hear([])).toBe(true);
        expect(ids()).toEqual([]);
    });

    it('goes as the newest, the next one marked in its turn: at once if it swims, else as it comes in', () => {
        const came = { atOnce: 0, later: 0 };
        for (let seed = 1; seed <= 12; seed++) {
            const { world, school, ids, watch, newest } = heard(seed);
            const swam = ids().includes(numbered(58).id);
            expect(school.hear(less([59]))).toBe(true);
            expect(ids()).not.toContain(numbered(59).id);
            expect(newest()).toEqual(swam ? [58] : []);
            if (!swam) watch(MADE.wait[1] + 0.1);
            came[swam ? 'atOnce' : 'later']++;
            expect(newest()).toEqual([58]);
            expect(school.cast[0]?.fish.number).toBe(58);
            expect(world.fish.filter(({ marked }) => marked).map(({ id }) => id)).toEqual([numbered(58).id]);
            expect(ids()).toHaveLength(24);
        }
        expect(Math.min(came.atOnce, came.later)).toBeGreaterThan(0);
    });

    it('gone before the list says so, or shown again since, leaves the mark to the first of the list', () => {
        const { school, watch, newest } = heard(1);
        // Reported, and the API knew it no more
        school.leave(numbered(59).id);
        school.hear(less([59]));
        watch(MADE.wait[1] + 0.1);
        expect(newest()).toEqual([58]);
        const shown = heard(2);
        shown.school.hear(less([59]));
        shown.watch(MADE.wait[1] + LONGEST);
        shown.school.hear(others);
        shown.watch(MADE.wait[1] + 0.1);
        expect(shown.newest()).toEqual([59]);
    });

    it('is passed over for the mark once reported and gone', () => {
        const { school, watch, newest } = heard(3);
        school.keepOut(numbered(59).id);
        school.hear(ordinary(60));
        while (school.cast.some(({ fish }) => fish.number === 59)) watch(SWAP_WAIT[1]);
        school.hear(others);
        watch(MADE.wait[1] + 0.1);
        expect(newest()).toEqual([58]);
    });

    it('leaves the mark to a newer one it does not hold yet, the visitor just made it', () => {
        const { school, newest } = heard(1);
        school.arrive({ status: 'swimming', fish: numbered(60) });
        school.hear(others);
        expect(newest()).toEqual([60]);
    });

    it("leaves the mark to the first of the list when it is the visitor's own, hidden by reports meanwhile", () => {
        const me: Me = { status: 'swimming', fish: numbered(60) };
        const { world, school, newest } = heard(1, me, ordinary(60), 60);
        expect(newest()).toEqual([60]);
        school.ownStands('hidden');
        expect(newest()).toEqual([]);
        // A list the edge kept from before holds it still, first
        school.hear(ordinary(60));
        expect(newest()).toEqual([59]);
        expect(world.fish.filter(({ marked }) => marked).map(({ id }) => id)).toEqual([numbered(59).id]);
    });

    it('found by the visitor before the list held it, is marked the newest once the list does', () => {
        const { school, newest } = heard(1);
        school.bring(numbered(60));
        expect(newest()).toEqual([59]);
        // Its place among the names changes: said so, once
        expect(school.hear(ordinary(60))).toBe(true);
        expect(newest()).toEqual([60]);
        expect(school.hear(ordinary(60))).toBe(false);
        expect(newest()).toEqual([60]);
    });

    it('or under another name: it swims on with it', () => {
        const { school } = heard(1, NONE, ordinary(5));
        const renamed = [...ordinary(5).slice(0, 3), { ...numbered(2), name: 'Bulle' }, numbered(1)];
        expect(school.hear(renamed)).toBe(true);
        expect(school.cast.find(({ fish }) => fish.number === 2)?.fish.name).toBe('Bulle');
        expect(school.hear(renamed)).toBe(false);
    });

    it("has the name under it written again: the owner's shows for everyone", () => {
        const world = createWorld(1, TANK);
        const { drawer } = fakeDrawer();
        const refit = vi.spyOn(drawer, 'refit');
        const school = startSchool(world, drawer, [...ordinary(5), OWNERS], NONE, SIZE);
        school.hear([...ordinary(5), { ...OWNERS, name: 'Bulle' }]);
        expect(refit.mock.calls).toEqual([[OWNERS.id]]);
    });

    it.each([
        ['one of a full tank', 5, SIZE],
        ['the newest of a full tank', 9, SIZE],
        ['one of a tank with room', 5, 24],
        ['the newest of a tank with room', 9, 24]
    ])(
        "whose number was swapped with the owner's goes, and comes back as it is now, once only: %s",
        (_which, n, size) => {
            const list = [
                ...[...less([n], ordinary(9)), { ...OWNERS, number: n }].toSorted((a, b) => b.number - a.number),
                { ...numbered(n), number: 0, name: 'Nexlein' }
            ];
            const numbers = new Map(list.map((fish) => [fish.id, fish.number]));
            for (let seed = 1; seed <= 2; seed++) {
                const { world, school, ids, newest } = heard(seed, NONE, [...ordinary(9), OWNERS], size);
                const swam = ids();
                expect(school.hear(list)).toBe(swam.includes(OWNERS.id) || swam.includes(numbered(n).id));
                const odd: string[] = [];
                const watch = () => {
                    if (new Set(world.fish.map(({ id }) => id)).size < world.fish.length) odd.push('twice at once');
                    for (const { fish } of school.cast)
                        if (fish.number !== numbers.get(fish.id)) odd.push(`${fish.name} still #${fish.number}`);
                };
                const king = () => school.cast.find(({ fish }) => isOwners(fish))?.fish;
                watch();
                // Asked again as the page does; the owner's comes at its next visit, a minute or two later
                for (let lists = 0; lists < 6 && !(king() && newest().length > 0); lists++) {
                    run(world, school, 45, true, watch, 1 / 30);
                    school.hear(list);
                }
                expect(odd).toEqual([]);
                expect(king()).toMatchObject({ id: numbered(n).id, name: 'Nexlein' });
                expect(newest()).toEqual([9]);
            }
        }
    );

    it('or, while the visitor looks at it, swims on as it is drawn until they look away', () => {
        const list = [...less([5], ordinary(9)), { ...OWNERS, number: 5 }, { ...numbered(5), number: 0 }];
        const { school } = heard(1, NONE, [...ordinary(9), OWNERS]);
        const of = (id: string) => school.cast.find(({ fish }) => fish.id === id)?.fish.number;
        school.keep(OWNERS.id);
        school.hear(list);
        expect([of(OWNERS.id), of(numbered(5).id)]).toEqual([0, undefined]);
        // Hidden since, too: the list holds another under its old number
        school.keep(undefined);
        school.hear(list.filter(({ id }) => id !== OWNERS.id));
        expect(of(OWNERS.id)).toBeUndefined();
    });

    it("goes too when the list holds no owner's fish meanwhile, the server keeping it as it was", () => {
        const { school } = heard(1, NONE, [...ordinary(9), OWNERS]);
        const owners = () => school.cast.some(({ fish }) => isOwners(fish));
        // Hidden by him, no other in its place: it swims on till the end of its stay
        school.hear(ordinary(9));
        expect(owners()).toBe(true);
        school.hear([...less([5], ordinary(9)), { ...OWNERS, number: 5 }]);
        expect(owners()).toBe(false);
    });

    it("or, the visitor's own, comes in anew, the newest no more once it is the owner's", () => {
        const { school, newest, watch } = heard(1, { status: 'swimming', fish: numbered(9) }, ordinary(9));
        expect(newest()).toEqual([9]);
        school.arrive({ status: 'swimming', fish: { ...numbered(9), number: 0 } });
        expect(newest()).toEqual([]);
        school.hear([{ ...OWNERS, number: 9 }, ...less([9], ordinary(9)), { ...numbered(9), number: 0 }]);
        watch(MADE.wait[1] + LONGEST);
        expect(newest()).toEqual([9]);
        expect(school.cast.find(({ newest: first }) => first)?.fish.id).toBe(OWNERS.id);
    });

    it("or with other links: it swims on with them, the owner's in its dress, the visitor's own as it is", () => {
        const me: Me = { status: 'swimming', fish: linked(numbered(8)) };
        const { school } = heard(1, me, [linked(numbered(9)), numbered(8), numbered(7), OWNERS]);
        const of = (n: number) => school.cast.find(({ fish }) => fish.number === n)!.fish;
        const { dress } = of(0);
        expect(dress).toBeDefined();
        school.hear([numbered(9), numbered(8), linked(numbered(7)), linked(OWNERS)]);
        expect([of(9).links, of(8).links, of(7).links]).toEqual([undefined, { github: 'nemo' }, { github: 'nemo' }]);
        expect(of(0)).toEqual({ ...linked(OWNERS), dress });
        // As they were: the same fish, so its card is not shown again
        const before = of(9);
        school.hear([numbered(9), numbered(8), linked(numbered(7)), linked(OWNERS)]);
        expect(of(9)).toBe(before);
    });

    it('never comes back when the visitor reported it, though the list still holds it', () => {
        const { school, watch } = heard(1, NONE, few, SIZE);
        const out = few.find(({ id }) => !school.cast.some(({ fish }) => fish.id === id))!;
        school.keepOut(out.id);
        school.hear(few);
        expect(watch(300).some(({ number }) => number === out.number)).toBe(false);
    });
});
