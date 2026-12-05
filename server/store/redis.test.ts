// The Redis store against a real Redis behind SRH, the open-source stand-in for Upstash's REST API (docs/checks.md):
// CI always runs it; locally it runs when ASCIARIUM_TEST_REDIS_URL and ASCIARIUM_TEST_REDIS_TOKEN are set.
import { describe, expect, it } from 'vitest';
import { newFish, storeContract } from './contract.ts';
import { RedisStore } from './redis.ts';
import { StoreUnavailable } from './store.ts';

const url = process.env.ASCIARIUM_TEST_REDIS_URL;
const token = process.env.ASCIARIUM_TEST_REDIS_TOKEN;

if (process.env.CI && !(url && token)) {
    throw new Error('CI must test the Redis store: set ASCIARIUM_TEST_REDIS_URL and ASCIARIUM_TEST_REDIS_TOKEN');
}

// These tests empty the database: never point them at anything but a local one
if (url && !['localhost', '127.0.0.1'].includes(new URL(url).hostname)) {
    throw new Error('ASCIARIUM_TEST_REDIS_URL must be a local address (localhost): these tests empty the database');
}

if (url && token) {
    const fresh = async () => {
        const store = new RedisStore(url, token);
        await store.run([['FLUSHDB']]);
        return store;
    };

    storeContract('redis', fresh);

    describe('redis: what expires', () => {
        it('keeps a nonce and a counter no longer than asked', async () => {
            const store = await fresh();
            await store.spendNonce('abc', 1800);
            await store.take([{ key: 'limit:x', ttl: 3600, max: 10 }]);
            await store.take([{ key: 'limit:x', ttl: 3600, max: 10 }]);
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
            const base = { target: id, now: Date.now(), windowMs: 86_400_000, toHide: 3, autoHidePerDay: 5 };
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
            const base = { target: id, now: Date.UTC(2026, 11, 5, 12), windowMs: 86_400_000, autoHidePerDay: 5 };
            await store.report({ ...base, reporter: 'r1', block: 'n1', blockYesterday: 'n0', toHide: 1 });
            const [ttl = 0] = (await store.run([['TTL', 'auto-hidden:2026-12-05']])) as number[];
            expect(ttl).toBeGreaterThan(0);
            expect(ttl).toBeLessThanOrEqual(2 * 86_400);
        });

        it('gives a counter its lifetime when it starts, and keeps it as it grows', async () => {
            const store = await fresh();
            await store.take([{ key: 'limit:y', ttl: 60, max: 10 }]);
            await store.run([['EXPIRE', 'limit:y', 30]]);
            await store.take([{ key: 'limit:y', ttl: 60, max: 10 }]);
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

        it('keeps a new fish in three keys: the counter, the fish and the tank', async () => {
            const store = await fresh();
            const { id } = await store.create(newFish('Nemo'));
            const keys = (await store.run([['KEYS', '*']]))[0] as string[];
            expect(keys.toSorted()).toEqual([`fish:${id}`, 'fish-made', 'tank'].toSorted());
        });
    });
}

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
