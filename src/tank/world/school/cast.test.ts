import { describe, expect, it } from 'vitest';
import type { Me, OwnFish } from '../../../../shared/api.ts';
import type { Fish } from '../../../../shared/fish.ts';
import { arrival, bringing, firstCast, nextSwap, relief } from './cast.ts';
import { seeded } from '../chance.ts';
import { latest, member as memberOf, numbered } from '../../../../tests/fixtures.ts';

const numbers = (cast: { fish: Fish }[]) => cast.map((member) => member.fish.number);

/** Fish number `n` as the visitor's own, swimming; or hidden by reports. */
const mine = (n: number): OwnFish => ({ status: 'swimming', fish: numbered(n) });
const hiddenMine = (n: number): OwnFish => ({ status: 'hidden', fish: numbered(n) });
/** A visitor without a fish. */
const NONE: Me = { status: 'none' };

describe('the first cast', () => {
    it("puts the visitor's fish and the newest in, on the middle plane", () => {
        const cast = firstCast(latest(60), mine(3), 24, seeded(1));
        const newest = cast.find((member) => member.fish.number === 59);
        const own = cast.find((member) => member.fish.number === 3);
        expect(newest).toMatchObject({ depth: 1, newest: true, own: false, hidden: false, reported: false });
        expect(own).toMatchObject({ depth: 1, newest: false, own: true, hidden: false, reported: false });
    });

    it("marks the visitor's fish the newest when it is newer than the list, which the edge may keep a minute", () => {
        const cast = firstCast(latest(60), mine(60), 24, seeded(1));
        expect(cast.filter((member) => member.newest).map((member) => member.fish.number)).toEqual([60]);
        expect(cast.find((member) => member.own)).toMatchObject({ depth: 1, newest: true });
        // Hidden by reports, it never is, left out of the list or still in the one the edge keeps
        for (const pool of [latest(60), latest(61)]) {
            const hidden = firstCast(pool, hiddenMine(60), 24, seeded(1));
            expect(hidden.filter((member) => member.newest).map((member) => member.fish.number)).toEqual([59]);
        }
    });

    it("marks the visitor's fish hidden while reports hide it, and no other", () => {
        const cast = firstCast(latest(60), hiddenMine(3), 24, seeded(1));
        expect(cast.filter((member) => member.hidden).map((member) => member.fish.number)).toEqual([3]);
    });

    it("finds room for the visitor's fish when it is older than the latest 60", () => {
        const cast = firstCast(latest(60, 159), mine(5), 24, seeded(1));
        expect(numbers(cast)).toContain(5);
        expect(cast).toHaveLength(24);
    });

    it('holds 24 fish at most, each once; every fish when there are fewer', () => {
        const full = firstCast(latest(60), mine(59), 24, seeded(1));
        expect(new Set(numbers(full)).size).toBe(24);
        expect(full.filter((member) => member.own && member.newest)).toHaveLength(1);
        expect(numbers(firstCast(latest(7), mine(2), 24, seeded(1))).toSorted((a, b) => a - b)).toEqual([
            0, 1, 2, 3, 4, 5, 6
        ]);
    });

    it('draws the others at random from the whole pool, not only the latest', () => {
        const cast = firstCast(latest(60), NONE, 24, seeded(1));
        expect(numbers(cast).some((n) => n < 36)).toBe(true);
        expect(numbers(firstCast(latest(60), NONE, 24, seeded(2)))).not.toEqual(numbers(cast));
    });

    it.each<Me>([NONE, { status: 'removed' }])("has no fish of the visitor's when the API says $status", (me) => {
        const cast = firstCast(latest(60), me, 24, seeded(1));
        expect(cast.filter((member) => member.own)).toEqual([]);
        expect(cast.filter((member) => member.newest).map((member) => member.fish.number)).toEqual([59]);
    });

    it("is empty in an empty tank, or holds only the visitor's fish", () => {
        expect(firstCast([], NONE, 24, seeded(1))).toEqual([]);
        expect(numbers(firstCast([], mine(0), 24, seeded(1)))).toEqual([0]);
    });
});

/** A random source that gives these values in turn, then 0. */
const rolls = (...values: number[]) => {
    let at = 0;
    return () => values[at++] ?? 0;
};

/** Another fish with the number of `fish`: the numbers are unique in the tank, so this stands for a tie. */
const twin = (fish: Fish): Fish => ({ ...fish, id: '00000000-0000-4000-8000-0000000000ff' });

describe('the first cast of a link to a fish', () => {
    it("puts the linked fish first, on the middle plane, then the visitor's and the newest, each once", () => {
        const cast = firstCast(latest(60), mine(3), 24, seeded(1), numbered(30));
        expect(numbers(cast).slice(0, 3)).toEqual([30, 3, 59]);
        expect(cast[0]).toMatchObject({ depth: 1, own: false, newest: false });
        expect(new Set(numbers(cast)).size).toBe(24);
    });

    it('finds room for a linked fish older than the latest 60, and marks one newer than the list the newest', () => {
        expect(numbers(firstCast(latest(60), NONE, 24, seeded(1), numbered(0)))[0]).toBe(0);
        const newer = firstCast(latest(60), mine(3), 24, seeded(1), numbered(60));
        expect(newer.filter((member) => member.newest).map((member) => member.fish.number)).toEqual([60]);
        expect(numbers(newer).slice(0, 2)).toEqual([60, 3]);
    });

    it("never marks the visitor's own fish the newest while reports hide it, linked or not", () => {
        const cast = firstCast(latest(60), hiddenMine(70), 24, seeded(1), numbered(70));
        expect(cast[0]).toMatchObject({ own: true, hidden: true, newest: false });
        expect(cast.filter((member) => member.newest).map((member) => member.fish.number)).toEqual([59]);
    });

    it("brings the visitor's own fish as theirs, and the newest as the newest", () => {
        const own = firstCast(latest(60), mine(3), 24, seeded(1), numbered(3));
        expect(own[0]).toMatchObject({ own: true });
        expect(numbers(own).filter((number) => number === 3)).toHaveLength(1);
        const newest = firstCast(latest(60), NONE, 24, seeded(1), numbered(59));
        expect(newest[0]).toMatchObject({ newest: true });
        expect(numbers(newest).filter((number) => number === 59)).toHaveLength(1);
    });
});

describe("the owner's fish, #0", () => {
    const owners = numbered(0);

    it('swims in the first cast whenever the pool holds it, on the middle plane, once', () => {
        for (const seed of [1, 2, 3]) {
            const cast = firstCast(latest(60), NONE, 24, seeded(seed));
            expect(numbers(cast).slice(0, 2)).toEqual([59, 0]);
            expect(numbers(cast).filter((number) => number === 0)).toHaveLength(1);
            expect(cast[1]).toMatchObject({ depth: 1, own: false, newest: false });
        }
        expect(numbers(firstCast(latest(60), mine(0), 24, seeded(1))).filter((number) => number === 0)).toHaveLength(1);
        expect(numbers(firstCast(latest(60, 60), NONE, 24, seeded(1)))).not.toContain(0);
    });

    it('is dressed anew each time it comes, by a number of its own; no other fish is', () => {
        const casts = [1, 2, 3].map((seed) => firstCast(latest(60), NONE, 24, seeded(seed)));
        const found = [4, 5].map((seed) => bringing([], owners, 24, [], seeded(seed)).coming);
        const made = arrival([], { status: 'swimming', fish: owners }, 24, [], seeded(6)).coming;
        const members = [...casts.flat(), ...found, made];
        const dresses = members.filter(({ fish }) => fish.number === 0).map(({ fish }) => fish.dress);
        expect(new Set(dresses).size).toBe(6);
        for (const dress of dresses) expect(dress).toBeGreaterThanOrEqual(0);
        // Brought from a search's row, which dressed it to show it, it comes in the dress seen there
        const [shown] = found;
        expect(bringing([], shown!.fish, 24, [], seeded(7)).coming.fish).toEqual(shown!.fish);
        expect(members.filter(({ fish }) => fish.number !== 0 && 'dress' in fish)).toEqual([]);
    });

    it('is never what a swap takes out or brings in, nor what makes room for an arrival', () => {
        const cast = [memberOf(numbered(9), { newest: true }), memberOf(owners)];
        expect(nextSwap(cast, latest(9), [], seeded(1))).toBeUndefined();
        expect(nextSwap([memberOf(numbered(5))], [owners], [], seeded(1))).toBeUndefined();
        expect(arrival(cast, { status: 'swimming', fish: numbered(4) }, 2, [], seeded(1)).leaving).toBeUndefined();
        expect(bringing(cast, numbered(4), 2, [], seeded(1)).leaving).toBeUndefined();
    });

    it('is relieved by a fish that waits, on a plane drawn as any other; by none when none waits', () => {
        const cast = [memberOf(owners), memberOf(numbered(2))];
        // The fish first, then its plane
        expect(relief(cast, latest(4), rolls(0.9, 0.1))).toEqual(memberOf(numbered(1), { depth: 0 }));
        expect(relief(cast, latest(4), rolls(0, 0.9))).toEqual(memberOf(numbered(3), { depth: 2 }));
        expect(relief(cast, [owners, numbered(2)], seeded(1))).toBeUndefined();
    });
});

describe('the plane of a drawn fish', () => {
    // Two fish: the newest takes the middle plane, the other is drawn (first roll) then given a plane (second roll)
    it.each([
        [0.24, 0],
        [0.25, 1],
        [0.74, 1],
        [0.75, 2],
        [0.99, 2]
    ])('is plane %s -> %s: far below a quarter, near from three quarters', (roll, depth) => {
        const cast = firstCast(latest(2, 2), NONE, 2, rolls(0, roll));
        expect(cast.map((member) => member.depth)).toEqual([1, depth]);
    });
});

describe('a tie in the numbers', () => {
    it("keeps the listed newest when the visitor's fish only equals it", () => {
        const pool = latest(5);
        const cast = firstCast(pool, { status: 'swimming', fish: twin(numbered(4)) }, 24, seeded(1));
        expect(cast.filter((member) => member.newest).map((member) => member.fish.id)).toEqual([numbered(4).id]);
    });

    it('keeps the newest of the cast when the arriving fish only equals it', () => {
        const cast = firstCast(latest(5), NONE, 24, seeded(1));
        const { coming, former } = arrival(cast, { status: 'swimming', fish: twin(numbered(4)) }, 24, [], seeded(2));
        expect(coming.newest).toBe(false);
        expect(former).toBeUndefined();
    });
});

describe('a swap', () => {
    it("never takes out the visitor's fish or the newest, and brings one not swimming yet, on the same plane", () => {
        const pool = latest(60);
        const random = seeded(1);
        const cast = firstCast(pool, mine(3), 24, random);
        for (let i = 0; i < 200; i++) {
            const swap = nextSwap(cast, pool, [], random);
            if (!swap) throw new Error('no swap with 36 fish waiting');
            expect(swap.leaving.own || swap.leaving.newest).toBe(false);
            expect(numbers(cast)).not.toContain(swap.coming.fish.number);
            expect(swap.coming.depth).toBe(swap.leaving.depth);
            cast[cast.indexOf(swap.leaving)] = swap.coming;
        }
    });

    it('leaves the fish kept in: the held one, its card open, and the linked one', () => {
        const pool = latest(60);
        const random = seeded(1);
        const cast = firstCast(pool, NONE, 24, random);
        const kept = [cast[5]?.fish.id, cast[9]?.fish.id];
        for (let i = 0; i < 200; i++) expect(kept).not.toContain(nextSwap(cast, pool, kept, random)?.leaving.fish.id);
    });

    it('waits when every fish of the pool swims already', () => {
        const pool = latest(7);
        expect(nextSwap(firstCast(pool, NONE, 24, seeded(1)), pool, [], seeded(1))).toBeUndefined();
    });
});

describe("the visitor's fish, made during the visit", () => {
    it('swims first, on the middle plane, as theirs and the newest', () => {
        const cast = firstCast(latest(10), NONE, 24, seeded(1));
        const { coming, leaving, former } = arrival(cast, mine(10), 24, [], seeded(2));
        expect(coming).toEqual({
            fish: numbered(10),
            depth: 1,
            own: true,
            newest: true,
            hidden: false,
            reported: false
        });
        expect(leaving).toBeUndefined();
        expect(former).toMatchObject({ fish: numbered(9), newest: true });
    });

    it('takes a fish out of a full cast, never one kept; the newest before it may go, as the newest no more', () => {
        const pool = latest(60);
        const random = seeded(1);
        const cast = firstCast(pool, NONE, 24, random);
        const kept = [cast[5]?.fish.id, cast[9]?.fish.id];
        const left = new Set<number>();
        for (let i = 0; i < 300; i++) {
            const { leaving } = arrival(cast, mine(60), 24, kept, random);
            if (!leaving) throw new Error('nobody left a full cast');
            expect(kept).not.toContain(leaving.fish.id);
            left.add(leaving.fish.number);
        }
        expect(left).toContain(59);
    });

    it('is not the newest when it is older than the newest swimming, which stays: found by the cookie, made elsewhere', () => {
        const cast = firstCast(latest(60, 159), NONE, 24, seeded(1));
        for (let i = 0; i < 100; i++) {
            const { coming, leaving, former } = arrival(cast, mine(5), 24, [], seeded(i));
            expect(coming).toMatchObject({ own: true, newest: false, depth: 1 });
            expect(former).toBeUndefined();
            expect(leaving?.newest).toBe(false);
        }
    });

    it('is hidden, and never the newest, while reports hide it', () => {
        const cast = firstCast(latest(10), NONE, 24, seeded(1));
        expect(arrival(cast, hiddenMine(10), 24, [], seeded(1)).coming).toMatchObject({
            own: true,
            newest: false,
            hidden: true
        });
    });

    it('waits for no room when nobody may leave', () => {
        const cast = firstCast(latest(2), NONE, 2, seeded(1));
        const held = cast.find((member) => !member.newest)?.fish.id;
        expect(arrival(cast, hiddenMine(2), 2, [held], seeded(1)).leaving).toBeUndefined();
    });
});

describe('a fish found by its link', () => {
    it('comes in on the middle plane, neither yours nor the newest, as a full cast makes room', () => {
        const cast = firstCast(latest(60), mine(3), 24, seeded(1));
        const found = numbered(500);
        const kept = [cast[5]?.fish.id];
        const random = seeded(4);
        const left = new Set<number>();
        for (let i = 0; i < 300; i++) {
            const { coming, leaving } = bringing(cast, found, 24, kept, random);
            expect(coming).toMatchObject({ fish: found, depth: 1, own: false, newest: false });
            if (!leaving) throw new Error('nobody left a full cast');
            expect(leaving.own || leaving.newest).toBe(false);
            expect(kept).not.toContain(leaving.fish.id);
            left.add(leaving.fish.number);
        }
        expect(left.size).toBeGreaterThan(15);
    });

    it('takes nobody out of a cast with room, nor when nobody may leave', () => {
        const cast = firstCast(latest(4), mine(3), 24, seeded(1));
        expect(bringing(cast, numbered(500), 24, [], seeded(1)).leaving).toBeUndefined();
        // Yours and the newest only
        const two = firstCast(latest(2), mine(0), 2, seeded(1));
        expect(bringing(two, numbered(500), 2, [], seeded(1)).leaving).toBeUndefined();
    });
});
