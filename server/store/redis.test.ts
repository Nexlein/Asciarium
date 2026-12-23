// The Redis store against a real Redis behind SRH, the open-source stand-in for Upstash's REST API (docs/checks.md):
// CI always runs it; locally it runs when ASCIARIUM_TEST_REDIS_URL and ASCIARIUM_TEST_REDIS_TOKEN are set
// (npm run test:redis sets them), and otherwise shows as skipped.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { storeContract } from './contract.ts';
import { newFish } from '../../tests/fixtures.ts';
import { DAY_S } from '../../shared/time.ts';
import { REPORTS } from '../rules.ts';
import { LOAD_BATCH, RedisStore } from './redis.ts';
import type { Backup, FishState } from './store.ts';
import { cleanFish, idAndNumber, StoreUnavailable } from './store.ts';

const url = process.env.ASCIARIUM_TEST_REDIS_URL ?? '';
const token = process.env.ASCIARIUM_TEST_REDIS_TOKEN ?? '';

if (process.env.CI && !(url && token)) {
    throw new Error('CI must test the Redis store: set ASCIARIUM_TEST_REDIS_URL and ASCIARIUM_TEST_REDIS_TOKEN');
}

// These tests empty the database: never point them at anything but a local one
if (url && !['localhost', '127.0.0.1'].includes(new URL(url).hostname)) {
    throw new Error('ASCIARIUM_TEST_REDIS_URL must be a local address (localhost): these tests empty the database');
}

/** An empty database: only the tests below call it, and they run with both variables set. */
const fresh = async () => {
    const store = new RedisStore(url, token);
    await store.run([['FLUSHDB']]);
    return store;
};

describe.skipIf(!(url && token))('redis behind SRH', () => {
    storeContract('redis', fresh);

    describe('redis: what expires', () => {
        it('keeps a nonce and a counter no longer than asked', async () => {
            const store = await fresh();
            await store.spendNonce('abc', 1800);
            await store.take([{ key: 'limit:x', ttl: 3600, max: 10 }], Date.now());
            await store.take([{ key: 'limit:x', ttl: 3600, max: 10 }], Date.now());
            const [nonceTtl, counterTtl] = (await store.run([
                ['TTL', 'nonce:abc'],
                ['TTL', 'limit:x']
            ])) as number[];
            expect(nonceTtl).toBeGreaterThan(1790);
            expect(nonceTtl).toBeLessThanOrEqual(1800);
            expect(counterTtl).toBeGreaterThan(3590);
            expect(counterTtl).toBeLessThanOrEqual(3600);
        });

        it('keeps each report 24 hours from its own time: a later report never stretches an earlier one', async () => {
            const store = await fresh();
            const { id } = await store.create(newFish());
            const base = { target: id, now: Date.now(), ...REPORTS };
            const fieldTtls = async () =>
                (await store.run([
                    ['HPTTL', `reports:${id}:by`, 'FIELDS', 2, 'r1', 'r2'],
                    ['HPTTL', `reports:${id}:blocks`, 'FIELDS', 2, 'n1', 'n2']
                ])) as number[][];
            await store.report({ ...base, reporter: 'r1', block: 'n1', blockYesterday: 'n0' });
            const [byBefore = [], blocksBefore = []] = await fieldTtls();
            const [byFirst, blockFirst] = [byBefore.at(0) ?? 0, blocksBefore.at(0) ?? 0];
            await new Promise((resolve) => {
                setTimeout(resolve, 50);
            });
            await store.report({ ...base, reporter: 'r2', block: 'n2', blockYesterday: 'n0' });
            const [by = [], blocks = []] = await fieldTtls();
            expect(byFirst).toBeGreaterThan(86_000_000);
            expect(blockFirst).toBeGreaterThan(86_000_000);
            expect(by[0]).toBeLessThan(byFirst);
            expect(blocks[0]).toBeLessThan(blockFirst);
            expect([...by, ...blocks].every((ttl) => ttl > 0 && ttl <= 86_400_000)).toBe(true);
        });

        it('keeps the day count of automatic hides at most two days', async () => {
            const store = await fresh();
            const { id } = await store.create(newFish());
            // The first fish made here is one like any other: none is spared
            const base = { target: id, now: Date.UTC(2026, 11, 5, 12), ...REPORTS, spared: -1 };
            await store.report({ ...base, reporter: 'r1', block: 'n1', blockYesterday: 'n0', toHide: 1 });
            const [ttl = 0] = (await store.run([['TTL', 'auto-hidden:2026-12-05']])) as number[];
            expect(ttl).toBeGreaterThan(0);
            expect(ttl).toBeLessThanOrEqual(2 * DAY_S);
        });

        it('gives a counter its lifetime when it starts, and keeps it as it grows', async () => {
            const store = await fresh();
            await store.take([{ key: 'limit:y', ttl: 60, max: 10 }], Date.now());
            await store.run([['EXPIRE', 'limit:y', 30]]);
            await store.take([{ key: 'limit:y', ttl: 60, max: 10 }], Date.now());
            const [ttl = 0] = (await store.run([['TTL', 'limit:y']])) as number[];
            expect(ttl).toBeLessThanOrEqual(30);
            expect(ttl).toBeGreaterThan(0);
        });

        it('finds a removed fish by its record', async () => {
            const store = await fresh();
            const { id } = await store.create(newFish());
            await store.run([
                ['HDEL', `fish:${id}`, 'json'],
                ['HSET', `fish:${id}`, 'status', 'removed']
            ]);
            expect(await store.find(id)).toEqual({ status: 'removed', id, number: 0 });
        });

        it('keeps only the status and the number of a deleted fish, and none of its reports', async () => {
            const store = await fresh();
            const { id } = await store.create(newFish());
            const now = Date.now();
            await store.report({ target: id, reporter: 'r1', block: 'n1', blockYesterday: 'n0', now, ...REPORTS });
            await store.remove(id);
            const [fields, reports] = await store.run([
                ['HGETALL', `fish:${id}`],
                ['EXISTS', `reports:${id}:by`, `reports:${id}:blocks`]
            ]);
            expect((fields as string[]).toSorted()).toEqual(['0', 'number', 'removed', 'status']);
            expect(reports).toBe(0);
        });

        it('swaps nothing when a fish changed between reading it and the swap', async () => {
            const store = await fresh();
            const first = await store.create(newFish('First'));
            const second = await store.create(newFish('Second'));
            // The owner's other window deletes the second fish just before the swap runs
            const meddled = new RedisStore(url, token, async (input, init) => {
                if (typeof init?.body === 'string' && init.body.includes('EVAL')) await store.remove(second.id);
                return fetch(input, init);
            });
            expect(await meddled.swap(first.id, second.id)).toBe('changed');
            expect(await store.find(first.id)).toEqual({ status: 'swimming', fish: first });
            expect(await store.list(60)).toEqual([first]);
        });

        it('renames nothing when the fish changed between reading it and the rename: its new links stay', async () => {
            const store = await fresh();
            const fish = await store.create(newFish('Nielsen'));
            // Its visitor saves links just before the rename runs
            const meddled = new RedisStore(url, token, async (input, init) => {
                if (typeof init?.body === 'string' && init.body.includes('EVAL'))
                    await store.setLinks(fish, { github: 'Nexlein' });
                return fetch(input, init);
            });
            expect(await meddled.rename(fish.id, 'Nexlein')).toBe('changed');
            const linked = { ...fish, links: { github: 'Nexlein' } };
            expect(await store.find(fish.id)).toEqual({ status: 'swimming', fish: linked });
            expect(await store.list(60)).toEqual([linked]);
        });

        it('swaps a fish whose stored JSON holds a link no longer kept, and keeps it without that link', async () => {
            const store = await fresh();
            const first = await store.create(newFish('First'));
            const second = await store.create(newFish('Second'));
            // A link its kind no longer takes, as once a rule grows stricter: readLinks drops it, cleanFish too
            const json = JSON.stringify(cleanFish(first, first.number));
            const stale = JSON.stringify({ ...JSON.parse(json), links: { github: 'not--kept' } });
            await store.run([
                ['HSET', `fish:${first.id}`, 'json', stale],
                ['ZREM', 'tank', json],
                ['ZADD', 'tank', first.number, stale]
            ]);
            expect(await store.swap(first.id, second.id)).toBe('done');
            expect(await store.find(first.id)).toEqual({ status: 'swimming', fish: { ...first, number: 1 } });
            expect(await store.list(60)).toEqual([
                { ...first, number: 1 },
                { ...second, number: 0 }
            ]);
        });

        it('keeps a new fish in three keys: the counter, the fish and the tank', async () => {
            const store = await fresh();
            const { id } = await store.create(newFish('Nemo'));
            const keys = (await store.run([['KEYS', '*']]))[0] as string[];
            expect(keys.toSorted()).toEqual([`fish:${id}`, 'fish-made', 'tank'].toSorted());
        });

        it("stores a new fish as cleanFish's JSON, byte for byte, in its record and the tank: the scripts remove one by the other", async () => {
            const store = await fresh();
            const made = await store.create(newFish('Nemo "the" \\ fish'));
            const json = JSON.stringify(cleanFish(made, made.number));
            const [record, tank] = await store.run([
                ['HGET', `fish:${made.id}`, 'json'],
                ['ZRANGE', 'tank', 0, -1]
            ]);
            expect(record).toBe(json);
            expect(tank).toEqual([json]);
        });
    });

    describe('redis: backup', () => {
        it('takes no backup into a database that holds fish, even without its counter', async () => {
            const store = await fresh();
            const swimming = await store.create(newFish('Swims'));
            const backup = await store.backup();
            await store.run([['DEL', 'fish-made']]);
            // Another fish's backup: only the tank tells
            const other = cleanFish(newFish('Other'), 0);
            expect(await store.load({ ...backup, fish: [{ status: 'swimming', fish: other }] })).toBe('not-empty');
            expect(await store.load(backup)).toBe('not-empty');
            // Only a deleted fish's record left: no tank, no counter, but its key
            await store.remove(swimming.id);
            expect(await store.load({ ...backup, fish: [{ status: 'removed', id: swimming.id, number: 0 }] })).toBe(
                'not-empty'
            );
            // Only the set of the fish whose links were taken off
            const emptied = await fresh();
            await emptied.run([['SADD', 'unlinked', swimming.id]]);
            expect(await emptied.load(backup)).toBe('not-empty');
        });

        it('takes the links lock off a deleted fish: its record and the set forget it', async () => {
            const store = await fresh();
            const fish = await store.create({ ...newFish('Unlinked'), links: { github: 'Nexlein' } });
            expect(await store.unlink(fish.id)).toBe('done');
            expect(await store.run([['SISMEMBER', 'unlinked', fish.id]])).toEqual([1]);
            expect(await store.remove(fish.id)).toBe('done');
            expect(
                await store.run([
                    ['SISMEMBER', 'unlinked', fish.id],
                    ['HEXISTS', `fish:${fish.id}`, 'unlinked']
                ])
            ).toEqual([0, 0]);
        });

        it('loads a full request of fish and more, each request under a megabyte; a cut import run again keeps what changed since', async () => {
            await fresh();
            // One fish more than a request carries: two requests, the second cut, and no fish more than that needs
            const fish = Array.from({ length: LOAD_BATCH + 1 }, (_, number): FishState => {
                const made = cleanFish(newFish(`Fish ${number}`), number);
                if (number % 7 === 0) return { status: 'removed', id: made.id, number };
                // A few fish in each batch whose links the owner took off
                const marked = number % 11 === 3 ? { unlinked: true as const } : {};
                return number % 5 === 1
                    ? { status: 'hidden', fish: made, ...marked }
                    : { status: 'swimming', fish: made, ...marked };
            });
            const waiting = fish.flatMap((state) => (state.status === 'hidden' ? [state.fish.id] : [])).toSorted();
            const next = fish.length + 100;
            const backup: Backup = { version: 1, made: next, fish, waiting };
            const sizes: number[] = [];
            let cut = true;
            const store = new RedisStore(url, token, (input, init) => {
                sizes.push(typeof init?.body === 'string' ? init.body.length : 0);
                // The second request of the first import never arrives
                if (cut && sizes.length === 2) {
                    cut = false;
                    return Promise.reject(new TypeError('fetch failed'));
                }
                return fetch(input, init);
            });
            await expect(store.load(backup)).rejects.toBeInstanceOf(StoreUnavailable);
            const [, hidden, swimming] = fish.map((state) => idAndNumber(state).id);
            // The first batch's hidden fish already waits for the owner, who restores it and deletes another
            expect(await store.find(hidden ?? '')).toMatchObject({ status: 'hidden' });
            expect(await store.needsOwner()).toBe(true);
            await store.restore(hidden ?? '', Date.now());
            await store.remove(swimming ?? '');
            // A visitor's fish takes the next number after the backup's
            const visitor = await store.create(newFish('Visitor'));
            expect(visitor.number).toBe(next);
            const [ttl] = (await store.run([['TTL', 'restoring']])) as number[];
            expect(ttl).toBeGreaterThan(86_000);
            expect(ttl).toBeLessThanOrEqual(86_400);

            expect(await store.load(backup)).toBe('done');
            const changed = fish.map((state): FishState => {
                if (state.status === 'hidden' && state.fish.id === hidden)
                    return { status: 'swimming', fish: state.fish };
                if (state.status === 'swimming' && state.fish.id === swimming) {
                    return { status: 'removed', id: state.fish.id, number: state.fish.number };
                }
                return state;
            });
            const after = await store.backup();
            expect(after).toEqual({
                version: 1,
                made: next + 1,
                fish: [...changed, { status: 'swimming', fish: visitor }],
                waiting: waiting.filter((id) => id !== hidden)
            });
            // One member of the tank per swimming fish: none written twice
            const swimmers = after.fish.filter((state) => state.status === 'swimming').length;
            expect(await store.run([['ZCARD', 'tank']])).toEqual([swimmers]);
            expect(Math.max(...sizes)).toBeLessThan(1_000_000);
        });

        it('exports thousands of fish in a few commands: the swimming ones by pages of the tank, the others one by one', async () => {
            const clean = await fresh();
            const fish = Array.from({ length: 2500 }, (_, number): FishState => {
                const made = cleanFish(newFish(`Fish ${number}`), number);
                if (number === 7) return { status: 'removed', id: made.id, number };
                return number === 11 ? { status: 'hidden', fish: made } : { status: 'swimming', fish: made };
            });
            const waiting = fish.flatMap((state) => (state.status === 'hidden' ? [state.fish.id] : []));
            const backup: Backup = { version: 1, made: 2500, fish, waiting };
            expect(await clean.load(backup)).toBe('done');
            let commands = 0;
            const store = new RedisStore(url, token, (input, init) => {
                commands += (JSON.parse(typeof init?.body === 'string' ? init.body : '[]') as unknown[]).length;
                return fetch(input, init);
            });
            expect(await store.backup()).toEqual(backup);
            // 3 pages of the tank, a few SCAN pages, the 2 fish not swimming, then the count, the waiting list and the
            // fish whose links were taken off
            expect(commands).toBeLessThan(20);
        });

        it('reads again from its own key a fish hidden after its page of the tank was read', async () => {
            const clean = await fresh();
            const fish = await clean.create(newFish('Nemo'));
            let hidden = false;
            const store = new RedisStore(url, token, async (input, init) => {
                const response = await fetch(input, init);
                if (!hidden && typeof init?.body === 'string' && init.body.includes('ZRANGE')) {
                    hidden = true;
                    await clean.hide(fish.id);
                }
                return response;
            });
            expect(await store.backup()).toEqual({
                version: 1,
                made: 1,
                fish: [{ status: 'hidden', fish }],
                waiting: [fish.id]
            });
        });

        it('says done when the last batch ran but its answer was lost, and again the same day', async () => {
            const clean = await fresh();
            const fish = Array.from({ length: 1500 }, (_, number): FishState => ({
                status: 'swimming',
                fish: cleanFish(newFish(`Fish ${number}`), number)
            }));
            const backup: Backup = { version: 1, made: 1500, fish, waiting: [] };
            let loads = 0;
            const store = new RedisStore(url, token, async (input, init) => {
                const response = await fetch(input, init);
                if (typeof init?.body === 'string' && init.body.includes('EVAL')) loads += 1;
                // The second batch, the last, runs; its answer never comes back
                if (loads === 2) throw new TypeError('fetch failed');
                return response;
            });
            await expect(store.load(backup)).rejects.toBeInstanceOf(StoreUnavailable);
            expect(await clean.load(backup)).toBe('done');
            expect(await clean.load(backup)).toBe('done');
            expect(await clean.backup()).toEqual(backup);
        });
    });
});

describe('redis: the REST calls', () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const answer =
        (status: number, body: unknown): typeof fetch =>
        (input, init) => {
            calls.push({ url: input instanceof Request ? input.url : input.toString(), init: init ?? {} });
            return Promise.resolve(Response.json(body, { status }));
        };

    it('posts every call to /pipeline with the token', async () => {
        calls.length = 0;
        const store = new RedisStore('https://example.upstash.io/', 'secret', answer(200, [{ result: 2 }]));
        expect(await store.needsOwner()).toBe(true);
        expect(calls[0]?.url).toBe('https://example.upstash.io/pipeline');
        expect(new Headers(calls[0]?.init.headers).get('authorization')).toBe('Bearer secret');
        expect(JSON.parse(calls[0]?.init.body as string)).toEqual([['SCARD', 'moderation']]);
    });

    describe('a counter found full', () => {
        afterEach(() => {
            vi.useRealTimers();
            vi.restoreAllMocks();
        });

        it('answers full again without a call until its window ends: a refused attempt counts nowhere', async () => {
            vi.useFakeTimers({ now: Date.UTC(2026, 11, 7, 12, 30), toFake: ['Date'] });
            calls.length = 0;
            const store = new RedisStore('https://x.test', 't', answer(200, [{ result: 1 }]));
            const hour = { key: 'limit:hour', ttl: 3600, max: 1 };
            const day = { key: 'limit:day', ttl: 86_400, max: 1 };
            expect(await store.take([hour, day], Date.now())).toBe(1);
            expect(await store.take([hour, day], Date.now())).toBe(1);
            expect(await store.take([day], Date.now())).toBe(0);
            expect(calls).toHaveLength(1);
            // The next day: the store is asked again
            vi.setSystemTime(Date.UTC(2026, 11, 8));
            expect(await store.take([hour, day], Date.now())).toBe(1);
            expect(calls).toHaveLength(2);
        });

        it('is held to the end of the window the request arrived in, though the store hears of it past midnight', async () => {
            calls.length = 0;
            const store = new RedisStore('https://x.test', 't', answer(200, [{ result: 0 }]));
            const day = { key: 'limit:2026-12-07:hash', ttl: 86_400, max: 1 };
            const midnight = Date.UTC(2026, 11, 8);
            // The clock passes midnight between the request's arrival and the store's turn
            vi.useFakeTimers({ now: midnight + 1, toFake: ['Date'] });
            expect(await store.take([day], midnight - 1)).toBe(0);
            // Nothing holds it past its day: the store is asked again
            expect(await store.take([day], midnight + 2)).toBe(0);
            expect(calls).toHaveLength(2);
        });

        it('is dropped, with the network hash in its key, at the first take past its window: one that passes too', async () => {
            vi.useFakeTimers({ now: Date.UTC(2026, 11, 7, 12, 30), toFake: ['Date'] });
            // The hour's counter is full, then the next take passes
            const results = [0, -1];
            const store = new RedisStore('https://x.test', 't', () =>
                Promise.resolve(Response.json([{ result: results.shift() }]))
            );
            expect(await store.take([{ key: 'limit:hour', ttl: 3600, max: 1 }], Date.now())).toBe(0);
            const dropped = vi.spyOn(Map.prototype, 'delete');
            vi.setSystemTime(Date.UTC(2026, 11, 7, 13));
            expect(await store.take([{ key: 'limit:day', ttl: 86_400, max: 9 }], Date.now())).toBe(-1);
            expect(dropped).toHaveBeenCalledWith('limit:hour');
        });

        it('is dropped at the first request past its window, whatever it asks: kept until then', async () => {
            vi.useFakeTimers({ now: Date.UTC(2026, 11, 7, 12, 30), toFake: ['Date'] });
            const store = new RedisStore('https://x.test', 't', answer(200, [{ result: 0 }]));
            expect(await store.take([{ key: 'limit:hour', ttl: 3600, max: 1 }], Date.now())).toBe(0);
            const dropped = vi.spyOn(Map.prototype, 'delete');
            store.forget(Date.UTC(2026, 11, 7, 12, 59));
            expect(dropped).not.toHaveBeenCalled();
            store.forget(Date.UTC(2026, 11, 7, 13));
            expect(dropped).toHaveBeenCalledWith('limit:hour');
        });

        it('is the only one kept: a take that passes asks the store each time', async () => {
            calls.length = 0;
            const store = new RedisStore('https://x.test', 't', answer(200, [{ result: -1 }]));
            const counter = { key: 'limit:day', ttl: 86_400, max: 9 };
            expect(await store.take([counter], Date.now())).toBe(-1);
            expect(await store.take([counter], Date.now())).toBe(-1);
            expect(calls).toHaveLength(2);
        });
    });

    it.each([
        ['no answer', () => Promise.reject(new TypeError('fetch failed'))],
        ['a server error', answer(502, { error: 'bad gateway' })],
        ['too many requests', answer(429, { error: 'slow down' })],
        ['the month spent', answer(400, { error: 'ERR max requests limit exceeded. Limit: 500000, Usage: 500000' })],
        ['the month spent, on a command', answer(200, [{ error: 'ERR max requests limit exceeded' }])],
        ['the data size spent', answer(200, [{ error: 'ERR DB capacity quota exceeded' }])],
        [
            'an answer cut while it is read',
            () =>
                Promise.resolve(
                    new Response(
                        new ReadableStream({
                            pull(controller) {
                                controller.error(new TypeError('terminated'));
                            }
                        }),
                        { status: 200 }
                    )
                )
        ]
    ])('is unavailable (503) on %s', async (_label, fetchFn) => {
        await expect(new RedisStore('https://x.test', 't', fetchFn).needsOwner()).rejects.toBeInstanceOf(
            StoreUnavailable
        );
    });

    it.each([
        ['that is not a list', { result: 1 }],
        ['short of a result', []],
        ['with a result that is no object', [null]]
    ])('says so on an answer %s', async (_label, body) => {
        await expect(new RedisStore('https://x.test', 't', answer(200, body)).needsOwner()).rejects.toThrow(
            'Upstash: unexpected answer'
        );
    });

    describe('a write refused for the data size', () => {
        afterEach(() => {
            vi.useRealTimers();
        });

        it.each([
            ['on a command', answer(200, [{ error: 'ERR DB capacity quota exceeded' }])],
            ['on the whole request', answer(400, { error: 'ERR DB capacity quota exceeded' })]
        ])('is remembered %s for a day after the last one, at no command', async (_label, fetchFn) => {
            vi.useFakeTimers({ now: Date.UTC(2026, 11, 18, 9, 0), toFake: ['Date'] });
            const store = new RedisStore('https://x.test', 't', fetchFn);
            expect(store.writesRefused(Date.now())).toBe(false);
            await expect(store.spendNonce('n', 60)).rejects.toBeInstanceOf(StoreUnavailable);
            expect(store.writesRefused(Date.UTC(2026, 11, 19, 8, 59))).toBe(true);
            expect(store.writesRefused(Date.UTC(2026, 11, 19, 9, 0))).toBe(false);
        });

        it.each([
            ['the month spent', answer(200, [{ error: 'ERR max requests limit exceeded' }])],
            ['no answer', () => Promise.reject(new TypeError('fetch failed'))],
            ['a command error', answer(200, [{ error: 'ERR wrong number of arguments' }])]
        ])('is not said for %s', async (_label, fetchFn) => {
            const store = new RedisStore('https://x.test', 't', fetchFn);
            await expect(store.spendNonce('n', 60)).rejects.toBeInstanceOf(Error);
            expect(store.writesRefused(Date.now())).toBe(false);
        });
    });

    it.each([
        ['a refused token', answer(401, { error: 'Unauthorized' })],
        ['a command error', answer(200, [{ error: 'ERR wrong number of arguments' }])],
        ['an answer of another shape', answer(200, { result: 1 })],
        ['too few results', answer(200, [])]
    ])('fails (500) on %s: a bug or a setting, not an outage', async (_label, fetchFn) => {
        const error = await new RedisStore('https://x.test', 't', fetchFn)
            .needsOwner()
            .catch((caught: unknown) => caught);
        expect(error).toBeInstanceOf(Error);
        expect(error).not.toBeInstanceOf(StoreUnavailable);
    });
});
