// The behaviour every store must have: the memory store (memory.test.ts) and Redis (redis.test.ts) both run these
// tests, so previews and production cannot drift apart.
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Fish } from '../../shared/fish.ts';
import { DAY_MS, HOUR_MS } from '../../shared/time.ts';
import { REPORTS } from '../rules.ts';
import type { OwnerStore, ReportInput } from './store.ts';
import { cleanFish } from './store.ts';
import { newFish } from '../../tests/fixtures.ts';

const noon = Date.UTC(2026, 11, 5, 12);

const LINKED = { linkedin: 'nielsen-cb', github: 'Nexlein', site: 'https://nexlein.dev' };

/** No fish made here is spared but in the test of it: the first one is one like any other. */
const NOBODY = -1;

function report(target: string, block: string, more: Partial<ReportInput> = {}): ReportInput {
    return {
        target,
        reporter: randomUUID(),
        block,
        blockYesterday: `${block}-yesterday`,
        now: noon,
        ...REPORTS,
        spared: NOBODY,
        ...more
    };
}

/** A fish hidden by reports from 3 blocks. */
async function hidden(store: OwnerStore, fishName = 'Hidden'): Promise<Fish> {
    const fish = await store.create(newFish(fishName));
    for (const block of ['n1', 'n2', 'n3']) {
        await store.report(report(fish.id, block));
    }
    return fish;
}

/** Runs the contract against a fresh, empty store for each test. */
export function storeContract(name: string, fresh: () => Promise<OwnerStore>): void {
    describe(`${name}: fish`, () => {
        it('starts empty', async () => {
            const store = await fresh();
            expect(await store.list(60)).toEqual([]);
            expect(await store.find(randomUUID())).toBeUndefined();
            expect(await store.needsOwner()).toBe(false);
        });

        it('numbers fish from #0 in the order they come, and finds each', async () => {
            const store = await fresh();
            const first = await store.create(newFish('Nemo'));
            const second = await store.create(newFish('Dory'));
            expect([first.number, second.number]).toEqual([0, 1]);
            expect(await store.find(second.id)).toEqual({ status: 'swimming', fish: second });
        });

        it('lists the latest swimming fish first, as many as asked', async () => {
            const store = await fresh();
            const made: Fish[] = [];
            for (const letter of ['A', 'B', 'C', 'D']) {
                made.push(await store.create(newFish(letter)));
            }
            expect(await store.list(3)).toEqual(made.toReversed().slice(0, 3));
        });

        it('keeps every field of a fish as it was given', async () => {
            const store = await fresh();
            const fish = newFish("D'Artagnan Zoé");
            const made = await store.create(fish);
            expect(made).toEqual({ ...fish, number: 0 });
            expect(await store.list(1)).toEqual([made]);
        });

        it('keeps only the fields a fish has, whatever else it is given', async () => {
            const store = await fresh();
            const fish = newFish();
            const given = { ...fish, number: 99, admin: true, colours: { ...fish.colours, extra: 1 } };
            const made = await store.create(given);
            expect(made).toEqual({ ...fish, number: 0 });
            expect(await store.list(1)).toEqual([made]);
            expect(await store.find(fish.id)).toEqual({ status: 'swimming', fish: made });
        });

        it('refuses an id already taken, without spending a number', async () => {
            const store = await fresh();
            const fish = newFish();
            await store.create(fish);
            await expect(store.create(fish)).rejects.toThrow('fish exists');
            expect((await store.create(newFish())).number).toBe(1);
        });

        it('lists nothing when asked for no fish', async () => {
            const store = await fresh();
            await store.create(newFish());
            expect(await store.list(0)).toEqual([]);
            expect(await store.list(-1)).toEqual([]);
        });

        it('never gives two fish made at once the same number', async () => {
            const store = await fresh();
            const made = await Promise.all(Array.from({ length: 20 }, () => store.create(newFish())));
            expect(made.map((fish) => fish.number).toSorted((a, b) => a - b)).toEqual(
                Array.from({ length: 20 }, (_, number) => number)
            );
        });
    });

    describe(`${name}: tokens and limits`, () => {
        it('spends a nonce once', async () => {
            const store = await fresh();
            expect(await store.spendNonce('abc', 1800)).toBe(true);
            expect(await store.spendNonce('abc', 1800)).toBe(false);
            expect(await store.spendNonce('abd', 1800)).toBe(true);
        });

        it('takes from every counter, or from none when one is full', async () => {
            const store = await fresh();
            const a = { key: 'a', ttl: 60, max: 2 };
            const b = { key: 'b', ttl: 60, max: 1 };
            expect(await store.take([], noon)).toBe(-1);
            expect(await store.take([a, b], noon)).toBe(-1);
            expect(await store.take([a, b], noon)).toBe(1);
            expect(await store.take([a], noon)).toBe(-1);
            expect(await store.take([a], noon)).toBe(0);
            expect(await store.take([b, a], noon)).toBe(0);
        });

        it('counts a request that arrived before midnight as one after it, in any order', async () => {
            const store = await fresh();
            const day = { key: 'limit:day', ttl: 86_400, max: 2 };
            const midnight = Date.UTC(2026, 11, 6);
            expect(await store.take([day], midnight + 1)).toBe(-1);
            expect(await store.take([day], midnight - 1)).toBe(-1);
            expect(await store.take([day], midnight - 1)).toBe(0);
            expect(await store.take([day], midnight + 2)).toBe(0);
        });

        it('never lets attempts made at once take more than the max', async () => {
            const store = await fresh();
            const counter = { key: 'c', ttl: 60, max: 5 };
            const taken = await Promise.all(Array.from({ length: 12 }, () => store.take([counter], noon)));
            expect(taken.filter((full) => full === -1)).toHaveLength(5);
        });
    });

    describe(`${name}: reports`, () => {
        it('ignores a fish that does not swim', async () => {
            const store = await fresh();
            expect(await store.report(report(randomUUID(), 'n1'))).toBe('gone');
        });

        it('takes one report per reporter and fish', async () => {
            const store = await fresh();
            const { id } = await store.create(newFish());
            const first = report(id, 'n1');
            expect(await store.report(first)).toBe('counted');
            expect(await store.report({ ...first, block: 'n2' })).toBe('already');
        });

        it('hides a fish reported from 3 blocks, and tells the owner', async () => {
            const store = await fresh();
            const { id } = await store.create(newFish());
            const other = await store.create(newFish('Dory'));
            expect(await store.report(report(id, 'n1'))).toBe('counted');
            expect(await store.report(report(id, 'n2'))).toBe('counted');
            expect(await store.needsOwner()).toBe(false);
            expect(await store.report(report(id, 'n3'))).toBe('hidden');
            expect((await store.find(id))?.status).toBe('hidden');
            expect(await store.list(60)).toEqual([other]);
            expect(await store.needsOwner()).toBe(true);
            expect(await store.report(report(id, 'n4'))).toBe('gone');
        });

        it('counts a block once, even across UTC midnight', async () => {
            const store = await fresh();
            const { id } = await store.create(newFish());
            await store.report(report(id, 'n1'));
            expect(await store.report(report(id, 'n1'))).toBe('counted');
            expect(await store.report(report(id, 'n2', { blockYesterday: 'n1' }))).toBe('counted');
            expect(await store.report(report(id, 'n3'))).toBe('counted');
            expect((await store.find(id))?.status).toBe('swimming');
        });

        it('counts reports for 24 hours, not a millisecond more', async () => {
            const store = await fresh();
            const kept = await store.create(newFish('A'));
            const dropped = await store.create(newFish('B'));
            for (const fish of [kept, dropped]) {
                await store.report(report(fish.id, 'n1'));
                await store.report(report(fish.id, 'n2'));
            }
            expect(await store.report(report(kept.id, 'n3', { now: noon + DAY_MS - 1 }))).toBe('hidden');
            expect(await store.report(report(dropped.id, 'n3', { now: noon + DAY_MS }))).toBe('counted');
            expect((await store.find(dropped.id))?.status).toBe('swimming');
        });

        it("never hides the fish it spares: each report puts it in the owner's list, and takes none of the day's hides", async () => {
            const store = await fresh();
            const owners = await store.create(newFish('Owner'));
            const spared = owners.number;
            const by = await store.create(newFish('Reporter'));
            const first = report(owners.id, 'n1', { spared, reporter: by.id });
            expect(await store.report(first)).toBe('waiting');
            expect(await store.report(first)).toBe('already');
            expect(await store.waiting(noon, DAY_MS)).toEqual([
                {
                    state: { status: 'swimming', fish: owners },
                    blocks: 1,
                    reporters: [{ status: 'swimming', fish: by }]
                }
            ]);
            for (let block = 2; block <= REPORTS.toHide + REPORTS.autoHidePerDay + 1; block++)
                expect(await store.report(report(owners.id, `n${block}`, { spared }))).toBe('waiting');
            expect(await store.find(owners.id)).toEqual({ status: 'swimming', fish: owners });
            // Kept by the owner, it waits no more, until the next report, a young fish's too
            expect(await store.restore(owners.id, noon)).toBe('done');
            expect(await store.waiting(noon, DAY_MS)).toEqual([]);
            expect(await store.report(report(owners.id, 'n1', { spared, now: noon + 1 }))).toBe('waiting');
            expect(await store.restore(owners.id, noon)).toBe('done');
            expect(await store.flag(owners.id, spared)).toBe('flagged');
            expect((await store.waiting(noon, DAY_MS)).map(({ state }) => state)).toEqual([
                { status: 'swimming', fish: owners }
            ]);
            // Another fish still takes its reports, and the day's hides are whole
            for (const outcome of ['counted', 'counted', 'hidden'])
                expect(await store.report(report(by.id, `m${outcome}${randomUUID()}`, { spared }))).toBe(outcome);
        });

        it('takes a reporter again once their report is 24 hours old', async () => {
            const store = await fresh();
            const { id } = await store.create(newFish());
            const first = report(id, 'n1');
            await store.report(first);
            expect(await store.report({ ...first, now: noon + DAY_MS - 1 })).toBe('already');
            expect(await store.report({ ...first, now: noon + DAY_MS })).toBe('counted');
        });

        it('hides on its own only so many fish a day; the next ones swim on and wait for the owner', async () => {
            const store = await fresh();
            const first = await store.create(newFish('A'));
            const second = await store.create(newFish('B'));
            const once = { autoHidePerDay: 1 };
            for (const block of ['n1', 'n2']) {
                await store.report(report(first.id, block, once));
                await store.report(report(second.id, block, once));
            }
            expect(await store.report(report(first.id, 'n3', once))).toBe('hidden');
            expect(await store.report(report(second.id, 'n3', once))).toBe('waiting');
            expect((await store.find(second.id))?.status).toBe('swimming');
            expect(await store.needsOwner()).toBe(true);
        });

        it('hides 5 fish a UTC day; the 6th waits, and the next day one more report hides it', async () => {
            const store = await fresh();
            const late = Date.UTC(2026, 11, 5, 23);
            const fish: Fish[] = [];
            const outcomes: string[] = [];
            for (const letter of ['A', 'B', 'C', 'D', 'E', 'F']) {
                const made = await store.create(newFish(letter));
                fish.push(made);
                for (const block of ['n1', 'n2', 'n3']) {
                    outcomes.push(await store.report(report(made.id, block, { now: late })));
                }
            }
            expect(outcomes.filter((outcome) => outcome !== 'counted')).toEqual([
                'hidden',
                'hidden',
                'hidden',
                'hidden',
                'hidden',
                'waiting'
            ]);
            const sixth = fish[5]?.id ?? '';
            expect((await store.find(sixth))?.status).toBe('swimming');
            const nextDay = Date.UTC(2026, 11, 6, 1);
            expect(await store.report(report(sixth, 'n4', { now: nextDay }))).toBe('hidden');
            expect(await store.list(60)).toEqual([]);
        });
    });

    describe(`${name}: the owner`, () => {
        it('lists what waits: hidden fish, with how many blocks reported them', async () => {
            const store = await fresh();
            expect(await store.waiting(noon, DAY_MS)).toEqual([]);
            const fish = await hidden(store);
            expect(await store.waiting(noon, DAY_MS)).toEqual([
                { state: { status: 'hidden', fish }, blocks: 3, reporters: [] }
            ]);
            // A day later the reports are out of the window: the fish still waits, its blocks no longer count
            expect(await store.waiting(noon + DAY_MS, DAY_MS)).toEqual([
                { state: { status: 'hidden', fish }, blocks: 0, reporters: [] }
            ]);
        });

        it('lists who reported each fish that waits within the window, by number, deleted ones too', async () => {
            const store = await fresh();
            const target = await store.create(newFish('Target'));
            const [a, b, c] = [
                await store.create(newFish('A')),
                await store.create(newFish('B')),
                await store.create(newFish('C'))
            ];
            for (const [reporter, block] of [
                [c, 'n1'],
                [a, 'n2'],
                [b, 'n3']
            ] as const) {
                await store.report(report(target.id, block, { reporter: reporter.id }));
            }
            // A reporter that names no fish is left out
            await store.report(report(target.id, 'n4'));
            await store.hide(b.id);
            await store.remove(c.id);
            const waits = await store.waiting(noon, DAY_MS);
            expect(waits.find(({ state }) => state.status === 'hidden' && state.fish.id === target.id)).toEqual({
                state: { status: 'hidden', fish: target },
                blocks: 3,
                reporters: [
                    { status: 'swimming', fish: a },
                    { status: 'hidden', fish: b },
                    { status: 'removed', id: c.id, number: 3 }
                ]
            });
            expect((await store.waiting(noon + DAY_MS, DAY_MS)).map(({ reporters }) => reporters)).toEqual([[], []]);
        });

        it("puts a swimming fish a young fish reported in the owner's list, and counts no report", async () => {
            const store = await fresh();
            const fish = await store.create(newFish());
            expect(await store.flag(fish.id, NOBODY)).toBe('flagged');
            expect(await store.flag(fish.id, NOBODY)).toBe('flagged');
            expect(await store.find(fish.id)).toEqual({ status: 'swimming', fish });
            expect(await store.needsOwner()).toBe(true);
            expect(await store.waiting(noon, DAY_MS)).toEqual([
                { state: { status: 'swimming', fish }, blocks: 0, reporters: [] }
            ]);
            // Hiding it still takes reports from 3 blocks
            expect(await store.report(report(fish.id, 'n1'))).toBe('counted');
            expect(await store.report(report(fish.id, 'n2'))).toBe('counted');
            // The owner keeps it: it leaves the list, and a young report no longer puts it back
            expect(await store.restore(fish.id, noon)).toBe('done');
            expect(await store.needsOwner()).toBe(false);
            expect(await store.flag(fish.id, NOBODY)).toBe('flagged');
            expect(await store.needsOwner()).toBe(false);
            expect(await store.waiting(noon, DAY_MS)).toEqual([]);
            expect(await store.flag(randomUUID(), NOBODY)).toBe('gone');
            await store.hide(fish.id);
            expect(await store.flag(fish.id, NOBODY)).toBe('gone');
            await store.remove(fish.id);
            expect(await store.flag(fish.id, NOBODY)).toBe('gone');
            expect(await store.needsOwner()).toBe(false);
        });

        it('lets a young report bring back a kept fish after its maker changes links, not after unlink', async () => {
            const store = await fresh();
            const fish = await store.create(newFish());
            const unlinked = await store.create({ ...newFish('Unlinked'), links: { github: 'Nexlein' } });
            for (const kept of [fish, unlinked]) expect(await store.restore(kept.id, noon)).toBe('done');
            expect(await store.unlink(unlinked.id)).toBe('done');
            await store.flag(fish.id, NOBODY);
            await store.flag(unlinked.id, NOBODY);
            expect(await store.needsOwner()).toBe(false);
            const changed = await store.setLinks(fish, { github: 'Nexlein' });
            expect(changed).toMatchObject({ links: { github: 'Nexlein' } });
            expect(await store.flag(fish.id, NOBODY)).toBe('flagged');
            expect(await store.needsOwner()).toBe(true);
        });

        it('finds a swimming fish by its number, and no hidden or deleted one', async () => {
            const store = await fresh();
            const first = await store.create(newFish('First'));
            const second = await store.create(newFish('Second'));
            expect(await store.numbered(0)).toEqual(first);
            expect(await store.numbered(1)).toEqual(second);
            expect(await store.numbered(2)).toBeUndefined();
            await store.hide(first.id);
            expect(await store.numbered(0)).toBeUndefined();
            await store.remove(second.id);
            expect(await store.numbered(1)).toBeUndefined();
        });

        it('finds the swimming fish with a link, the highest number first, as many as asked; none hidden', async () => {
            const store = await fresh();
            const first = await store.setLinks(await store.create(newFish('First')), LINKED);
            const second = await store.setLinks(await store.create(newFish('Second')), { github: 'nielsen-cb' });
            await store.create(newFish('Bare'));
            const third = await store.setLinks(await store.create(newFish('Third')), { linkedin: 'nielsen-cb' });
            expect(await store.search({ kind: 'name', name: 'nielsen-cb' }, 10)).toEqual([third, second, first]);
            expect(await store.search({ kind: 'linkedin', name: 'nielsen-cb' }, 10)).toEqual([third, first]);
            expect(await store.search({ kind: 'github', name: 'nexlein' }, 10)).toEqual([first]);
            expect(await store.search({ kind: 'name', name: 'nielsen-cb' }, 2)).toEqual([third, second]);
            expect(await store.search({ kind: 'name', name: 'nielsen-cb' }, 0)).toEqual([]);
            // A name inside another field, or part of a link, finds nothing
            expect(await store.search({ kind: 'name', name: 'first' }, 10)).toEqual([]);
            expect(await store.search({ kind: 'name', name: 'nielsen' }, 10)).toEqual([]);
            if (typeof third === 'string' || typeof first === 'string') throw new Error('links not set');
            await store.hide(third.id);
            await store.remove(first.id);
            expect(await store.search({ kind: 'name', name: 'nielsen-cb' }, 10)).toEqual([second]);
        });

        it("finds a link's whole value under its own kind only, never a fish's name, a field's or part of a link", async () => {
            const store = await fresh();
            const ada = await store.setLinks(await store.create(newFish('Ada')), { github: 'Other' });
            const linkedin = await store.setLinks(await store.create(newFish('In')), { linkedin: 'same-name' });
            const github = await store.setLinks(await store.create(newFish('Git')), { github: 'Same-Name' });
            // A site holds a GitHub link's words, not its quotes (an address escapes them): neither is found
            const quoted = 'https://ada.dev/%22github%22:%22ada%22';
            await store.setLinks(await store.create(newFish('Path')), { site: 'https://ada.dev/github/ada' });
            expect(await store.setLinks(await store.create(newFish('Quote')), { site: quoted })).toMatchObject({
                links: { site: quoted }
            });
            expect(await store.search({ kind: 'github', name: 'ada' }, 10)).toEqual([]);
            expect(await store.search({ kind: 'name', name: 'ada' }, 10)).toEqual([]);
            expect(await store.search({ kind: 'github', name: 'a' }, 10)).toEqual([]);
            expect(await store.search({ kind: 'name', name: 'github' }, 10)).toEqual([]);
            expect(await store.search({ kind: 'github', name: 'other' }, 10)).toEqual([ada]);
            expect(await store.search({ kind: 'linkedin', name: 'same-name' }, 10)).toEqual([linkedin]);
            expect(await store.search({ kind: 'github', name: 'same-name' }, 10)).toEqual([github]);
            expect(await store.search({ kind: 'name', name: 'same-name' }, 10)).toEqual([github, linkedin]);
        });

        it('hides a swimming fish until the owner decides', async () => {
            const store = await fresh();
            const fish = await store.create(newFish());
            expect(await store.hide(fish.id)).toBe('done');
            expect(await store.find(fish.id)).toEqual({ status: 'hidden', fish });
            expect(await store.list(60)).toEqual([]);
            expect(await store.needsOwner()).toBe(true);
            expect(await store.waiting(noon, DAY_MS)).toEqual([
                { state: { status: 'hidden', fish }, blocks: 0, reporters: [] }
            ]);
        });

        it('deletes a fish for good: a record keeps its number, nothing waits, its reports go', async () => {
            const store = await fresh();
            const fish = await hidden(store);
            expect(await store.remove(fish.id)).toBe('done');
            expect(await store.find(fish.id)).toEqual({ status: 'removed', id: fish.id, number: 0 });
            expect(await store.needsOwner()).toBe(false);
            expect(await store.waiting(noon, DAY_MS)).toEqual([]);
            expect(await store.remove(fish.id)).toBe('removed');
            expect(await store.restore(fish.id, noon)).toBe('removed');
            expect((await store.create(newFish())).number).toBe(1);
        });

        it('deletes a swimming fish out of the tank', async () => {
            const store = await fresh();
            const fish = await store.create(newFish());
            expect(await store.remove(fish.id)).toBe('done');
            expect(await store.list(60)).toEqual([]);
        });

        it('restores a hidden fish with its number; hiding it again takes new reporters from new blocks', async () => {
            const store = await fresh();
            const fish = await store.create(newFish());
            for (const block of ['n1', 'n2', 'n3']) {
                await store.report(report(fish.id, block, { reporter: `r-${block}` }));
            }
            expect(await store.restore(fish.id, noon + HOUR_MS)).toBe('done');
            expect(await store.find(fish.id)).toEqual({ status: 'swimming', fish });
            expect(await store.list(60)).toEqual([fish]);
            expect(await store.needsOwner()).toBe(false);
            const later = { now: noon + 2 * HOUR_MS };
            // The overruled reporters cannot report it again within the window
            expect(await store.report(report(fish.id, 'n1', { ...later, reporter: 'r-n1' }))).toBe('already');
            const outcomes = [];
            // New reporters from the blocks that reported it before count for nothing; three new blocks hide it
            for (const block of ['n1', 'n2', 'n3', 'n4', 'n5', 'n6']) {
                outcomes.push(await store.report(report(fish.id, block, later)));
            }
            expect(outcomes).toEqual(['counted', 'counted', 'counted', 'counted', 'counted', 'hidden']);
        });

        it('restores a fish that waits past the cap', async () => {
            const store = await fresh();
            const fish = await store.create(newFish());
            for (const block of ['n1', 'n2', 'n3']) {
                await store.report(report(fish.id, block, { autoHidePerDay: 0 }));
            }
            expect(await store.waiting(noon, DAY_MS)).toEqual([
                { state: { status: 'swimming', fish }, blocks: 3, reporters: [] }
            ]);
            expect(await store.restore(fish.id, noon)).toBe('done');
            expect(await store.needsOwner()).toBe(false);
            expect(await store.list(60)).toEqual([fish]);
        });

        it("swaps two numbers, in the tank too, so the owner's fish can be #0", async () => {
            const store = await fresh();
            const visitor = await store.create(newFish('Visitor'));
            const owner = await store.create(newFish('Owner fish'));
            expect(await store.swap(owner.id, visitor.id)).toBe('done');
            const swapped = { ...owner, number: 0 };
            expect(await store.find(owner.id)).toEqual({ status: 'swimming', fish: swapped });
            expect(await store.list(60)).toEqual([{ ...visitor, number: 1 }, swapped]);
            expect((await store.create(newFish())).number).toBe(2);
        });

        it('swaps with a hidden fish, which stays out of the tank', async () => {
            const store = await fresh();
            const fish = await hidden(store);
            const other = await store.create(newFish('Other'));
            expect(await store.swap(fish.id, other.id)).toBe('done');
            expect(await store.find(fish.id)).toEqual({ status: 'hidden', fish: { ...fish, number: 1 } });
            expect(await store.list(60)).toEqual([{ ...other, number: 0 }]);
        });

        it('gives a fish the name the owner types, in the tank too, and leaves it as it is otherwise', async () => {
            const store = await fresh();
            const fish = (await store.setLinks(await store.create(newFish('Nielsen')), LINKED)) as Fish;
            const other = await store.create(newFish('Other'));
            expect(await store.rename(fish.id, 'Nexlein')).toBe('done');
            const renamed = { ...fish, name: 'Nexlein' };
            expect(await store.find(fish.id)).toEqual({ status: 'swimming', fish: renamed });
            expect(await store.list(60)).toEqual([other, renamed]);
            expect(await store.search({ kind: 'github', name: 'nexlein' }, 10)).toEqual([renamed]);
        });

        it('renames a hidden fish, which stays out of the tank, and keeps its links locked', async () => {
            const store = await fresh();
            const fish = await hidden(store);
            await store.unlink(fish.id);
            expect(await store.rename(fish.id, 'Nexlein')).toBe('done');
            const renamed = { ...fish, name: 'Nexlein' };
            expect(await store.find(fish.id)).toEqual({ status: 'hidden', fish: renamed, unlinked: true });
            expect(await store.list(60)).toEqual([]);
            expect(await store.restore(fish.id, noon)).toBe('done');
            expect(await store.list(60)).toEqual([renamed]);
        });

        it('changes nothing for an unknown or deleted fish', async () => {
            const store = await fresh();
            const unknown = randomUUID();
            const fish = await store.create(newFish());
            expect(await store.hide(unknown)).toBe('unknown');
            expect(await store.remove(unknown)).toBe('unknown');
            expect(await store.restore(unknown, noon)).toBe('unknown');
            expect(await store.swap(fish.id, unknown)).toBe('unknown');
            expect(await store.rename(unknown, 'Nexlein')).toBe('unknown');
            await store.remove(fish.id);
            const other = await store.create(newFish('Other'));
            expect(await store.hide(fish.id)).toBe('removed');
            expect(await store.swap(fish.id, other.id)).toBe('removed');
            expect(await store.rename(fish.id, 'Nexlein')).toBe('removed');
            expect(await store.find(other.id)).toEqual({ status: 'swimming', fish: other });
        });
    });

    describe(`${name}: links`, () => {
        it('keeps the links a fish is made with, in the kinds’ order, and none it would not read back', async () => {
            const store = await fresh();
            const fish = newFish();
            const made = await store.create({ ...fish, links: { site: 'https://nexlein.dev', github: 'Nexlein' } });
            expect(made.links).toEqual({ github: 'Nexlein', site: 'https://nexlein.dev' });
            expect(Object.keys(made.links ?? {})).toEqual(['github', 'site']);
            const odd = await store.create({ ...newFish('Odd'), links: { site: 'http://nexlein.dev' } });
            expect(odd).not.toHaveProperty('links');
            expect(await store.list(2)).toEqual([odd, made]);
        });

        it('changes a swimming fish’s links in the tank too, and takes them all off', async () => {
            const store = await fresh();
            // A hyphen means something else in a Lua pattern: the script looks for the name as it is
            const fish = await store.create(newFish("L'été Jean-Luc"));
            const other = await store.create(newFish('Other'));
            const changed = await store.setLinks(fish, LINKED);
            expect(changed).toEqual({ ...fish, links: LINKED });
            expect(await store.find(fish.id)).toEqual({ status: 'swimming', fish: changed });
            expect(await store.list(60)).toEqual([other, changed]);
            const bare = await store.setLinks(fish, {});
            expect(bare).toEqual(fish);
            expect(await store.list(60)).toEqual([other, fish]);
        });

        it('changes no links of a fish hidden, deleted or unknown, nor of one renumbered since it was read', async () => {
            const store = await fresh();
            const hiddenFish = await hidden(store);
            expect(await store.setLinks(hiddenFish, LINKED)).toBe('gone');
            const removed = await store.create(newFish('Removed'));
            await store.remove(removed.id);
            expect(await store.setLinks(removed, LINKED)).toBe('gone');
            expect(await store.setLinks({ ...newFish('Unknown'), number: 9 }, LINKED)).toBe('gone');
            const fish = await store.create(newFish());
            const other = await store.create(newFish('Other'));
            await store.swap(fish.id, other.id);
            expect(await store.setLinks(fish, LINKED)).toBe('changed');
            expect(await store.find(fish.id)).toEqual({ status: 'swimming', fish: { ...fish, number: other.number } });
        });

        it('changes no links of a fish renamed since it was read: its new name stays', async () => {
            const store = await fresh();
            const fish = await store.create(newFish('Nielsen'));
            await store.rename(fish.id, 'Nexlein');
            expect(await store.setLinks(fish, LINKED)).toBe('changed');
            const renamed = { ...fish, name: 'Nexlein' };
            expect(await store.find(fish.id)).toEqual({ status: 'swimming', fish: renamed });
            expect(await store.setLinks(renamed, LINKED)).toEqual({ ...renamed, links: LINKED });
        });

        it('swaps two fish with links, as the owner may', async () => {
            const store = await fresh();
            const fish = await store.create({ ...newFish(), links: LINKED });
            const other = await store.create(newFish('Other'));
            expect(await store.swap(fish.id, other.id)).toBe('done');
            expect(await store.list(60)).toEqual([
                { ...fish, number: 1 },
                { ...other, number: 0 }
            ]);
            expect(await store.find(fish.id)).toEqual({ status: 'swimming', fish: { ...fish, number: 1 } });
        });

        it('lets the owner take the links off a swimming or a hidden fish, and leaves it as it is', async () => {
            const store = await fresh();
            const fish = await store.create({ ...newFish(), links: LINKED });
            expect(await store.unlink(fish.id)).toBe('done');
            const { links: _, ...bare } = fish;
            // Marked, for the visitor's change to be refused before it is counted
            expect(await store.find(fish.id)).toEqual({ status: 'swimming', fish: bare, unlinked: true });
            expect(await store.list(1)).toEqual([bare]);
            const hiddenFish = await store.create({ ...newFish('Hid'), links: LINKED });
            await store.hide(hiddenFish.id);
            expect(await store.unlink(hiddenFish.id)).toBe('done');
            const { links: __, ...hiddenBare } = hiddenFish;
            expect(await store.find(hiddenFish.id)).toEqual({ status: 'hidden', fish: hiddenBare, unlinked: true });
            expect(await store.unlink(randomUUID())).toBe('unknown');
            // Taken off for good: the visitor cannot put links back
            expect(await store.setLinks(bare, LINKED)).toBe('locked');
            expect(await store.find(fish.id)).toEqual({ status: 'swimming', fish: bare, unlinked: true });
            await store.remove(fish.id);
            expect(await store.unlink(fish.id)).toBe('removed');
        });
    });

    describe(`${name}: backup`, () => {
        it('backs up an empty store as no number taken', async () => {
            const store = await fresh();
            expect(await store.backup()).toEqual({ version: 1, made: 0, fish: [], waiting: [] });
        });

        it('backs up every fish in its state, by number, and loads it into an empty store as it was', async () => {
            const store = await fresh();
            const made: Fish[] = [];
            for (const fishName of ['A', 'B', 'C', 'D']) {
                // A's links go into the backup and come back with it
                made.push(await store.create({ ...newFish(fishName), ...(fishName === 'A' ? { links: LINKED } : {}) }));
            }
            const [a, b, c, d] = made.map(({ id }) => id) as [string, string, string, string];
            await store.hide(b);
            await store.remove(c);
            await store.swap(a, d);
            const [stateA, stateB, stateC, stateD] = await Promise.all([a, b, c, d].map((id) => store.find(id)));
            const listed = await store.list(60);
            const backup = await store.backup();
            expect(backup).toEqual({ version: 1, made: 4, fish: [stateD, stateB, stateC, stateA], waiting: [b] });

            const copy = await fresh();
            expect(await copy.load(backup)).toBe('done');
            expect(await copy.backup()).toEqual(backup);
            expect(await copy.list(60)).toEqual(listed);
            expect(await copy.find(c)).toEqual(stateC);
            // The list puts the highest number first: D, swapped to #0, last
            expect(await copy.numbered(0)).toEqual(listed.at(-1));
            expect(await copy.waiting(noon, DAY_MS)).toEqual([{ state: stateB, blocks: 0, reporters: [] }]);
            expect((await copy.create(newFish('E'))).number).toBe(4);
        });

        it('keeps the links the owner took off taken off through a backup loaded into an empty store', async () => {
            const store = await fresh();
            const [fish, hiddenFish, deleted] = [
                await store.create({ ...newFish('Swims'), links: LINKED }),
                await store.create({ ...newFish('Hid'), links: LINKED }),
                await store.create({ ...newFish('Gone'), links: LINKED })
            ];
            await store.hide(hiddenFish.id);
            for (const { id } of [fish, hiddenFish, deleted]) expect(await store.unlink(id)).toBe('done');
            await store.remove(deleted.id);
            const backup = await store.backup();
            // A deleted fish keeps its id and number only
            expect(backup.fish).toContainEqual({ status: 'removed', id: deleted.id, number: deleted.number });

            const copy = await fresh();
            expect(await copy.load(backup)).toBe('done');
            const { links: _, ...bare } = fish;
            const { links: __, ...hiddenBare } = hiddenFish;
            expect(await copy.find(fish.id)).toEqual({ status: 'swimming', fish: bare, unlinked: true });
            expect(await copy.find(hiddenFish.id)).toEqual({ status: 'hidden', fish: hiddenBare, unlinked: true });
            expect(await copy.setLinks(bare, LINKED)).toBe('locked');
            // Byte for byte, as `export` would write it again
            expect(JSON.stringify(await copy.backup())).toBe(JSON.stringify(backup));
        });

        it('drops the links lock of a fish deleted once its links were off: id and number only', async () => {
            const store = await fresh();
            const fish = await store.create({ ...newFish(), links: LINKED });
            expect(await store.unlink(fish.id)).toBe('done');
            expect(await store.remove(fish.id)).toBe('done');
            const removed = { status: 'removed', id: fish.id, number: fish.number };
            expect(await store.find(fish.id)).toStrictEqual(removed);
            expect((await store.backup()).fish).toStrictEqual([removed]);
        });

        it('keeps no network hash, report, counter or nonce', async () => {
            const store = await fresh();
            const fish = await store.create(newFish());
            const reports = ['net-a', 'net-b', 'net-c'].map((block) => report(fish.id, block));
            for (const input of reports) {
                await store.report(input);
            }
            await store.spendNonce('nonce-kept', 60);
            await store.take([{ key: 'limit:kept', ttl: 60, max: 5 }], noon);
            const text = JSON.stringify(await store.backup());
            for (const secret of ['net-', 'nonce-kept', 'limit:kept', ...reports.map(({ reporter }) => reporter)]) {
                expect(text).not.toContain(secret);
            }
        });

        it('takes a backup after an empty one', async () => {
            const store = await fresh();
            expect(await store.load({ version: 1, made: 0, fish: [], waiting: [] })).toBe('done');
            const fish = cleanFish(newFish('Back'), 0);
            expect(await store.load({ version: 1, made: 1, fish: [{ status: 'swimming', fish }], waiting: [] })).toBe(
                'done'
            );
            expect(await store.list(60)).toEqual([fish]);
            expect((await store.create(newFish())).number).toBe(1);
        });

        it('says done for the same backup loaded again: an import run twice', async () => {
            const source = await fresh();
            await source.create(newFish('Twice'));
            const backup = await source.backup();
            const copy = await fresh();
            expect(await copy.load(backup)).toBe('done');
            expect(await copy.load(backup)).toBe('done');
            expect(await copy.backup()).toEqual(backup);
        });

        it('loads only into an empty store', async () => {
            const store = await fresh();
            await store.create(newFish());
            const backup = await store.backup();
            expect(await store.load(backup)).toBe('not-empty');
            expect(await store.backup()).toEqual(backup);
        });
    });
}
