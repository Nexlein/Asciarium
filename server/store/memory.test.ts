import { describe, expect, it } from 'vitest';
import { storeContract } from './contract.ts';
import { newFish } from '../../tests/fixtures.ts';
import { MemoryStore } from './memory.ts';
import { LOADED_TTL_S } from './store.ts';

storeContract('memory', () => Promise.resolve(new MemoryStore()));

describe('memory: expiry', () => {
    it('says done for a backup loaded again for a day only, as the Redis mark', async () => {
        let now = 0;
        const store = new MemoryStore(() => now);
        const source = new MemoryStore();
        await source.create(newFish());
        const backup = await source.backup();
        expect(await store.load(backup)).toBe('done');
        now = LOADED_TTL_S * 1000 - 1;
        expect(await store.load(backup)).toBe('done');
        now = LOADED_TTL_S * 1000;
        expect(await store.load(backup)).toBe('not-empty');
    });

    it('forgets a nonce and a counter once their time is up', async () => {
        let now = 0;
        const store = new MemoryStore(() => now);
        const counter = { key: 'a', ttl: 60, max: 1 };
        await store.spendNonce('abc', 60);
        await store.take([counter], now);
        now = 59_999;
        expect(await store.spendNonce('abc', 60)).toBe(false);
        expect(await store.take([counter], now)).toBe(0);
        now = 60_000;
        expect(await store.spendNonce('abc', 60)).toBe(true);
        expect(await store.take([counter], now)).toBe(-1);
    });
});
