// When a creature passes by, who, and with whom (src/tank/passers/visits.ts).
import { describe, expect, it } from 'vitest';
import { seeded } from '../world/chance.ts';
import { HABITS } from './habits.ts';
import { startVisits } from './visits.ts';

const SEEDS = Array.from({ length: 1500 }, (_, seed) => seed + 1);
const FIRST_WAITS = SEEDS.map((seed) => startVisits(seeded(seed)).wait());
/** Every one that comes on each of these visits, the first eight times. */
const comes = (isPhone: boolean) =>
    SEEDS.slice(0, 500).flatMap((seed) => {
        const visits = startVisits(seeded(seed));
        return Array.from({ length: 8 }, () => visits.next(isPhone));
    });
const share = <T>(list: readonly T[], is: (item: T) => boolean) => list.filter(is).length / list.length;
/** The first three waits of a visit. */
function waits(seed: number): number[] {
    const visits = startVisits(seeded(seed));
    return [visits.wait(), visits.wait(), visits.wait()];
}
const mean = (sizes: readonly number[]) => sizes.reduce((sum, size) => sum + size, 0) / sizes.length;

describe('the waits', () => {
    it('last fifteen seconds at least, and some hardly more', () => {
        expect(Math.min(...FIRST_WAITS)).toBeGreaterThanOrEqual(15);
        expect(share(FIRST_WAITS, (wait) => wait < 30)).toBeGreaterThan(0.03);
    });

    it('last more than ten minutes for some visitors, not for most', () => {
        const none = share(FIRST_WAITS, (wait) => wait > 600);
        expect(none).toBeGreaterThan(0.04);
        expect(none).toBeLessThan(0.25);
        expect(share(FIRST_WAITS, (wait) => wait < 240)).toBeGreaterThan(0.5);
    });

    it('are drawn anew each time, the same again from one seed', () => {
        expect(new Set(waits(1)).size).toBe(3);
        expect(waits(1)).toEqual(waits(1));
    });
});

describe('who comes', () => {
    it('is any of the four, some more often than others on a given visit', () => {
        const kinds = comes(false).map(([first]) => first!.kind);
        for (const kind of Object.keys(HABITS)) expect(share(kinds, (each) => each === kind)).toBeGreaterThan(0.15);
        const visits = startVisits(seeded(3));
        const counts = Map.groupBy(
            Array.from({ length: 2000 }, () => visits.next(false)[0]!.kind),
            (kind) => kind
        );
        const often = [...counts.values()].map(({ length }) => length);
        expect(Math.max(...often) / Math.min(...often)).toBeGreaterThan(1.2);
    });

    it('comes alone most often, in threes at times, never more than two on a phone', () => {
        const companies = comes(false);
        expect(share(companies, ({ length }) => length === 1)).toBeGreaterThan(0.7);
        expect(share(companies, ({ length }) => length === 3)).toBeGreaterThan(0.01);
        expect(Math.max(...comes(true).map(({ length }) => length))).toBe(2);
        // Alike, one after another, each with a draw of its own
        for (const company of companies.filter(({ length }) => length > 1)) {
            expect(new Set(company.map(({ kind }) => kind)).size).toBe(1);
            expect(new Set(company.map(({ seed }) => seed)).size).toBe(company.length);
            const afters = company.map(({ after }) => after);
            expect(afters[0]).toBe(0);
            for (const [at, after] of afters.slice(1).entries()) expect(after - afters[at]!).toBeGreaterThan(0.7);
        }
    });

    it('swims in any plane, small, large, or very large, smaller on a phone', () => {
        const all = comes(false).flat();
        for (const depth of [0, 1, 2]) expect(share(all, (each) => each.depth === depth)).toBeGreaterThan(0.15);
        const turtles = all.filter(({ kind, depth }) => kind === 'turtle' && depth === 2).map(({ size }) => size);
        expect(Math.min(...turtles)).toBeLessThan(0.75);
        expect(Math.max(...turtles)).toBeGreaterThan(1.9);
        expect(
            Math.min(
                ...comes(true)
                    .flat()
                    .map(({ size }) => size)
            )
        ).toBeGreaterThanOrEqual(0.42);
        const small = mean(
            comes(true)
                .flat()
                .map(({ size }) => size)
        );
        expect(small).toBeLessThan(mean(all.map(({ size }) => size)) * 0.8);
    });
});
