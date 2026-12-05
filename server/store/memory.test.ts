import { describe, expect, it } from 'vitest';
import { storeContract } from './contract.ts';
import { MemoryStore } from './memory.ts';

storeContract('memory', () => Promise.resolve(new MemoryStore()));

describe('memory: expiry', () => {
    it('forgets a nonce and a counter once their time is up', async () => {
        let now = 0;
        const store = new MemoryStore(() => now);
        const counter = { key: 'a', ttl: 60, max: 1 };
        await store.spendNonce('abc', 60);
        await store.take([counter]);
        now = 59_999;
        expect(await store.spendNonce('abc', 60)).toBe(false);
        expect(await store.take([counter])).toBe(0);
        now = 60_000;
        expect(await store.spendNonce('abc', 60)).toBe(true);
        expect(await store.take([counter])).toBe(-1);
    });
});
