import { describe, expect, it } from 'vitest';
import { limitFish, limitReports } from './limits.ts';
import { networksOf } from './network.ts';
import { MemoryStore } from './store/memory.ts';
import type { Counter } from './store/store.ts';

const key = Buffer.alloc(32, 7);
const hour = 60 * 60 * 1000;
/** 12:30 UTC: 1800 seconds to the next hour, 41400 to the next day. */
const now = Date.UTC(2026, 11, 5, 12, 30);
const home = networksOf('203.0.113.7');

/** Runs `times` fish through the limits, one after the other, and answers the statuses of the refusals. */
async function fishFrom(store: MemoryStore, network = home, times = 1, at = now): Promise<(number | undefined)[]> {
    const statuses: (number | undefined)[] = [];
    for (let made = 0; made < times; made += 1) {
        // oxlint-disable-next-line no-await-in-loop -- the limits count in the order requests come
        statuses.push((await limitFish(store, key, network, at))?.status);
    }
    return statuses;
}

describe('limitFish', () => {
    it('takes 10 fish an hour from one address, then says when the hour ends', async () => {
        const store = new MemoryStore(() => now);
        expect(await fishFrom(store, home, 10)).toEqual(Array.from({ length: 10 }, () => undefined));
        const refused = await limitFish(store, key, home, now);
        expect(refused?.status).toBe(429);
        expect(refused?.headers.get('Retry-After')).toBe('1800');
        expect(await refused?.json()).toEqual({ error: 'too-many' });
        expect(await limitFish(store, key, home, now + hour)).toBeUndefined();
    });

    it('takes 30 fish a day from one address, then says when the day ends', async () => {
        const store = new MemoryStore(() => now);
        for (const at of [now - 3 * hour, now - 2 * hour, now - hour]) {
            // oxlint-disable-next-line no-await-in-loop -- the limits count in the order requests come
            expect(await fishFrom(store, home, 10, at)).not.toContain(429);
        }
        const refused = await limitFish(store, key, home, now);
        expect(refused?.status).toBe(429);
        expect(refused?.headers.get('Retry-After')).toBe('41400');
    });

    it('takes 30 fish an hour from one block, whatever its addresses', async () => {
        const store = new MemoryStore(() => now);
        for (let last = 1; last <= 30; last += 1) {
            // oxlint-disable-next-line no-await-in-loop -- the limits count in the order requests come
            expect(await limitFish(store, key, networksOf(`203.0.113.${last}`), now)).toBeUndefined();
        }
        expect((await limitFish(store, key, networksOf('203.0.113.31'), now))?.status).toBe(429);
        expect(await limitFish(store, key, networksOf('198.51.100.1'), now)).toBeUndefined();
    });

    it('counts in the tank only the fish their network let through', async () => {
        const store = new MemoryStore(() => now);
        await fishFrom(store, home, 15);
        expect(await store.count([{ key: 'limit:tank:2026-12-05', ttl: 86_400 }])).toEqual([11]);
    });

    it('takes 300 new fish a day in the whole tank, then says when the day ends', async () => {
        const store = new MemoryStore(() => now);
        for (let block = 0; block < 300; block += 1) {
            const network = networksOf(`10.${Math.floor(block / 256)}.${block % 256}.1`);
            // oxlint-disable-next-line no-await-in-loop -- the limits count in the order requests come
            expect(await limitFish(store, key, network, now)).toBeUndefined();
        }
        const refused = await limitFish(store, key, networksOf('192.0.2.1'), now);
        expect(refused?.status).toBe(429);
        expect(refused?.headers.get('Retry-After')).toBe('41400');
        expect(await refused?.json()).toEqual({ error: 'tank-full' });
    });

    it('keeps no part of the IP in its keys', async () => {
        const keys: string[] = [];
        class Spy extends MemoryStore {
            override count(counters: readonly Counter[]) {
                keys.push(...counters.map((counter) => counter.key));
                return super.count(counters);
            }
        }
        await limitFish(new Spy(() => now), key, networksOf('2001:db8:aa:bb::1'), now);
        await limitReports(new Spy(() => now), key, home, now);
        expect(keys).toHaveLength(6);
        expect(keys.join(' ')).not.toMatch(/203\.0\.113|2001:db8/);
    });
});

describe('limitReports', () => {
    it('takes 10 reports a day from one address, then says when the day ends', async () => {
        const store = new MemoryStore(() => now);
        for (let sent = 0; sent < 10; sent += 1) {
            // oxlint-disable-next-line no-await-in-loop -- the limit counts in the order requests come
            expect(await limitReports(store, key, home, now)).toBeUndefined();
        }
        const refused = await limitReports(store, key, home, now);
        expect(refused?.status).toBe(429);
        expect(refused?.headers.get('Retry-After')).toBe('41400');
    });
});
