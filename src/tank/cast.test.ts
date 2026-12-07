import { describe, expect, it } from 'vitest';
import type { Me } from '../../shared/api.ts';
import type { Fish } from '../../shared/fish.ts';
import { firstCast, nextSwap } from './cast.ts';
import { seeded } from './sim.ts';
import { NEMO } from '../../tests/fixtures.ts';

/** Fish number `n`, made on day `n` of December 2026. */
function fish(n: number): Fish {
    return {
        ...NEMO,
        id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
        number: n,
        name: `Fish ${n}`,
        createdAt: new Date(Date.UTC(2026, 11, 1, n)).toISOString()
    };
}

/** What `GET /api/fish` sends: the latest `count` fish, the highest number first, up to `top`. */
function latest(count: number, top = count - 1): Fish[] {
    return Array.from({ length: count }, (_, i) => fish(top - i));
}

const numbers = (cast: { fish: Fish }[]) => cast.map((member) => member.fish.number);

/** Fish number `n` as the visitor's own, swimming; or hidden by reports. */
const mine = (n: number): Me => ({ status: 'swimming', fish: fish(n) });
const hiddenMine = (n: number): Me => ({ status: 'hidden', fish: fish(n) });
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
        // Hidden by reports, it is left out of the list: newer than the list says nothing then
        const hidden = firstCast(latest(60), hiddenMine(60), 24, seeded(1));
        expect(hidden.filter((member) => member.newest).map((member) => member.fish.number)).toEqual([59]);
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

describe('a swap', () => {
    it("never takes out the visitor's fish or the newest, and brings one not swimming yet, on the same plane", () => {
        const pool = latest(60);
        const random = seeded(1);
        const cast = firstCast(pool, mine(3), 24, random);
        for (let i = 0; i < 200; i++) {
            const swap = nextSwap(cast, pool, undefined, random);
            if (!swap) throw new Error('no swap with 36 fish waiting');
            expect(swap.leaving.own || swap.leaving.newest).toBe(false);
            expect(numbers(cast)).not.toContain(swap.coming.fish.number);
            expect(swap.coming.depth).toBe(swap.leaving.depth);
            cast[cast.indexOf(swap.leaving)] = swap.coming;
        }
    });

    it('leaves the held fish in, its card open', () => {
        const pool = latest(60);
        const random = seeded(1);
        const cast = firstCast(pool, NONE, 24, random);
        const held = cast[5]?.fish.id;
        for (let i = 0; i < 200; i++) expect(nextSwap(cast, pool, held, random)?.leaving.fish.id).not.toBe(held);
    });

    it('waits when every fish of the pool swims already', () => {
        const pool = latest(7);
        expect(nextSwap(firstCast(pool, NONE, 24, seeded(1)), pool, undefined, seeded(1))).toBeUndefined();
    });
});
