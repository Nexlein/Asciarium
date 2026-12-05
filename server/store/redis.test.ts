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
            await store.count([{ key: 'limit:x', ttl: 3600 }]);
            await store.count([{ key: 'limit:x', ttl: 3600 }]);
            const [nonceTtl, counterTtl] = (await store.run([
                ['TTL', 'nonce:abc'],
                ['TTL', 'limit:x']
            ])) as number[];
            expect(nonceTtl).toBeGreaterThan(1790);
            expect(nonceTtl).toBeLessThanOrEqual(1800);
            expect(counterTtl).toBeGreaterThan(3590);
            expect(counterTtl).toBeLessThanOrEqual(3600);
        });

        it('keeps reports and the day count of hides no longer than their window', async () => {
            const store = await fresh();
            const { id } = await store.create(newFish());
            const base = {
                target: id,
                now: Date.UTC(2026, 11, 5, 12),
                windowMs: 86_400_000,
                toHide: 1,
                autoHidePerDay: 5
            };
            await store.report({ ...base, reporter: 'r1', block: 'n1', blockYesterday: 'n0' });
            const ttls = (await store.run([
                ['PTTL', `reports:${id}:by`],
                ['PTTL', `reports:${id}:blocks`],
                ['TTL', 'auto-hidden:2026-12-05']
            ])) as number[];
            expect(ttls[0]).toBeGreaterThan(86_000_000);
            expect(ttls[1]).toBeGreaterThan(86_000_000);
            expect(ttls[2]).toBeGreaterThan(0);
            expect(ttls.every((ttl) => ttl <= 2 * 86_400_000)).toBe(true);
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
        ['the month spent, on a command', answer(200, [{ error: 'ERR max requests limit exceeded' }])]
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
