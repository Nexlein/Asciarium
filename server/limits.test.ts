import { describe, expect, it } from 'vitest';
import { limitFish, limitReports } from './limits.ts';
import type { Network } from './network.ts';
import { networksOf } from './network.ts';
import { LIMITS } from './rules.ts';
import { MemoryStore } from './store/memory.ts';
import type { Counter } from './store/store.ts';
import { HOUR_MS } from '../shared/time.ts';

const key = Buffer.alloc(32, 7);
/** 12:30 UTC: 1800 seconds to the next hour, 41400 to the next day. */
const now = Date.UTC(2026, 11, 5, 12, 30);
const home = networksOf('203.0.113.7');

/** Sends `times` fish through the limits, one after the other: the status of each answer (undefined when taken). */
async function fishFrom(
    store: MemoryStore,
    network: Network,
    times: number,
    at = now
): Promise<(number | undefined)[]> {
    const statuses: (number | undefined)[] = [];
    for (let made = 0; made < times; made += 1) {
        // oxlint-disable-next-line no-await-in-loop -- the limits count in the order requests come
        statuses.push((await limitFish(store, key, network, at))?.status);
    }
    return statuses;
}

const taken = (count: number) => Array.from({ length: count }, () => undefined);
/** The nth IPv6 /64 of one /48: a block whose addresses each stay far under their own limit. */
const inBlock = (n: number) => networksOf(`2001:db8:aa:${n.toString(16)}::1`);

describe('limitFish', () => {
    it('takes 10 fish an hour from one address, then says when the hour ends', async () => {
        const store = new MemoryStore(() => now);
        expect(await fishFrom(store, home, 10)).toEqual(taken(10));
        const refused = await limitFish(store, key, home, now);
        expect(refused?.status).toBe(429);
        expect(refused?.headers.get('Retry-After')).toBe('1800');
        expect(await refused?.json()).toEqual({ error: 'too-many' });
        expect(await limitFish(store, key, home, now + HOUR_MS)).toBeUndefined();
    });

    it('takes 30 fish a day from one address, then says when the day ends', async () => {
        const store = new MemoryStore(() => now);
        for (const at of [now - 3 * HOUR_MS, now - 2 * HOUR_MS, now - HOUR_MS]) {
            // oxlint-disable-next-line no-await-in-loop -- the limits count in the order requests come
            expect(await fishFrom(store, home, 10, at)).toEqual(taken(10));
        }
        const refused = await limitFish(store, key, home, now);
        expect(refused?.status).toBe(429);
        expect(refused?.headers.get('Retry-After')).toBe('41400');
    });

    it('counts nothing for a refused attempt: retries spend neither the day nor the block', async () => {
        const store = new MemoryStore(() => now);
        expect(await fishFrom(store, home, 100)).toEqual([...taken(10), ...Array.from({ length: 90 }, () => 429)]);
        // The block's other addresses still have their own 10, and this address 20 more today
        expect(await fishFrom(store, networksOf('203.0.113.8'), 10)).toEqual(taken(10));
        expect(await fishFrom(store, home, 10, now + HOUR_MS)).toEqual(taken(10));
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

    it('takes 100 fish a day from one block', async () => {
        const store = new MemoryStore(() => now);
        for (let at = 0; at < 100; at += 1) {
            const network = networksOf(`203.0.113.${at + 1}`);
            const sent = now - 4 * HOUR_MS + Math.floor(at / 30) * HOUR_MS;
            // oxlint-disable-next-line no-await-in-loop -- the limits count in the order requests come
            expect(await limitFish(store, key, network, sent)).toBeUndefined();
        }
        const refused = await limitFish(store, key, networksOf('203.0.113.200'), now);
        expect(refused?.status).toBe(429);
        expect(refused?.headers.get('Retry-After')).toBe('41400');
    });

    it('counts an IPv6 /64 as one address and a /48 as one block', async () => {
        const store = new MemoryStore(() => now);
        for (let at = 1; at <= 10; at += 1) {
            // oxlint-disable-next-line no-await-in-loop -- the limits count in the order requests come
            expect(await limitFish(store, key, networksOf(`2001:db8:aa:bb::${at}`), now)).toBeUndefined();
        }
        expect((await limitFish(store, key, networksOf('2001:db8:aa:bb:ffff::1'), now))?.status).toBe(429);
        for (let subnet = 1; subnet <= 20; subnet += 1) {
            const networks = networksOf(`2001:db8:aa:${subnet.toString(16)}0::1`);
            // oxlint-disable-next-line no-await-in-loop -- the limits count in the order requests come
            expect(await limitFish(store, key, networks, now)).toBeUndefined();
        }
        expect((await limitFish(store, key, networksOf('2001:db8:aa:ff::1'), now))?.status).toBe(429);
        expect(await limitFish(store, key, networksOf('2001:db8:ab:1::1'), now)).toBeUndefined();
    });

    it('takes 500 new fish a day in the whole tank, then says when the day ends', async () => {
        const store = new MemoryStore(() => now);
        for (let block = 0; block < 500; block += 1) {
            const network = networksOf(`10.${Math.floor(block / 256)}.${block % 256}.1`);
            // oxlint-disable-next-line no-await-in-loop -- the limits count in the order requests come
            expect(await limitFish(store, key, network, now)).toBeUndefined();
        }
        const refused = await limitFish(store, key, networksOf('192.0.2.1'), now);
        expect(refused?.status).toBe(429);
        expect(refused?.headers.get('Retry-After')).toBe('41400');
        expect(await refused?.json()).toEqual({ error: 'tank-full' });
    });

    it('says the tank is full before a full hour: no visitor waits an hour to meet a full tank', async () => {
        const store = new MemoryStore(() => now);
        expect(await fishFrom(store, home, LIMITS.fishPerAddress.hour)).toEqual(taken(LIMITS.fishPerAddress.hour));
        for (let block = LIMITS.fishPerAddress.hour; block < LIMITS.tankPerDay; block += 1) {
            const network = networksOf(`10.${Math.floor(block / 256)}.${block % 256}.1`);
            // oxlint-disable-next-line no-await-in-loop -- the limits count in the order requests come
            expect(await limitFish(store, key, network, now)).toBeUndefined();
        }
        const refused = await limitFish(store, key, home, now);
        expect(refused?.status).toBe(429);
        expect(refused?.headers.get('Retry-After')).toBe('41400');
        expect(await refused?.json()).toEqual({ error: 'tank-full' });
    });

    it('says when to come back to the millisecond, never 0', async () => {
        const store = new MemoryStore(() => now);
        const lastMoment = Date.UTC(2026, 11, 5, 12, 59, 59, 999);
        await fishFrom(store, home, 10, lastMoment);
        expect((await limitFish(store, key, home, lastMoment))?.headers.get('Retry-After')).toBe('1');
        const top = Date.UTC(2026, 11, 5, 13);
        await fishFrom(store, home, 10, top);
        expect((await limitFish(store, key, home, top))?.headers.get('Retry-After')).toBe('3600');
    });

    it('keeps no part of the IP in its keys', async () => {
        const keys: string[] = [];
        class Spy extends MemoryStore {
            override take(counters: readonly Counter[]) {
                keys.push(...counters.map((counter) => counter.key));
                return super.take(counters);
            }
        }
        await limitFish(new Spy(() => now), key, networksOf('2001:db8:aa:bb::1'), now);
        await limitReports(new Spy(() => now), key, home, now);
        expect(keys).toHaveLength(7);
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
    it('takes 30 reports a day from one block, whatever addresses in it they come from', async () => {
        const store = new MemoryStore(() => now);
        for (let sent = 0; sent < 30; sent += 1) {
            // oxlint-disable-next-line no-await-in-loop -- the limit counts in the order requests come
            expect(await limitReports(store, key, inBlock(sent), now)).toBeUndefined();
        }
        const refused = await limitReports(store, key, inBlock(30), now);
        expect(refused?.status).toBe(429);
        expect(refused?.headers.get('Retry-After')).toBe('41400');
        // Another block is not held back
        expect(await limitReports(store, key, networksOf('2001:db8:ab::1'), now)).toBeUndefined();
    });
});
