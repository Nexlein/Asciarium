import { describe, expect, it } from 'vitest';
import { InstanceLimit } from './instance-limit.ts';
import { networksOf } from './network.ts';
import { INSTANCE_LIMITS } from './rules.ts';
import { HOUR_S } from '../shared/time.ts';

const key = Buffer.alloc(32, 3);
const noon = Date.UTC(2026, 11, 5, 12, 30);

/** Sends `count` requests from an address; answers how many got through. */
function send(limit: InstanceLimit, ip: string, count: number, now = noon): number {
    let through = 0;
    for (let sent = 0; sent < count; sent += 1) if (!limit.admit(networksOf(ip), key, now)) through += 1;
    return through;
}

describe('InstanceLimit', () => {
    it('lets an address send its day, then says when the day ends', () => {
        const limit = new InstanceLimit();
        expect(send(limit, '203.0.113.7', INSTANCE_LIMITS.perAddressDay)).toBe(INSTANCE_LIMITS.perAddressDay);
        const refused = limit.admit(networksOf('203.0.113.7'), key, noon);
        expect(refused?.status).toBe(429);
        expect(refused?.headers.get('Retry-After')).toBe(String(11.5 * HOUR_S));
        expect(send(limit, '203.0.113.8', 1)).toBe(1);
        expect(send(limit, '203.0.113.7', 1, Date.UTC(2026, 11, 6))).toBe(1);
    });

    it('refuses the request after the last one a day allows, at the smallest limit', () => {
        const limit = new InstanceLimit({ perAddressDay: 1, perBlockDay: 1, networksKept: 10 });
        expect(send(limit, '203.0.113.7', 2)).toBe(1);
        expect(send(limit, '203.0.113.8', 1)).toBe(0);
        expect(send(limit, '198.51.100.1', 1)).toBe(1);
    });

    it('counts an IPv6 /64 as one address, and a /48 as one block', () => {
        const limit = new InstanceLimit();
        const perAddress = INSTANCE_LIMITS.perAddressDay;
        expect(send(limit, '2001:db8:aa:1::1', perAddress / 2) + send(limit, '2001:db8:aa:1::2', perAddress)).toBe(
            perAddress
        );
        // Other /64s of the /48 until one gets nothing through: the block is full (each refusal past it costs time)
        let through = perAddress;
        for (let subnet = 2; subnet <= 100; subnet += 1) {
            const sent = send(limit, `2001:db8:aa:${subnet.toString(16)}::1`, perAddress);
            through += sent;
            if (sent === 0) break;
        }
        expect(through).toBe(INSTANCE_LIMITS.perBlockDay);
        expect(send(limit, '2001:db8:ab::1', 1)).toBe(1);
    });

    it('past the networks it keeps in a day, counts the new ones together, as one block: filling it frees no network', () => {
        const limit = new InstanceLimit({ perAddressDay: 3, perBlockDay: 5, networksKept: 4 });
        // Two addresses in two /24s: four networks, all it keeps
        expect(send(limit, '10.0.0.1', 1) + send(limit, '10.0.1.1', 1)).toBe(2);
        // A known address still counts on its own: it had 1 of its 3
        expect(send(limit, '10.0.1.1', 3)).toBe(2);
        // A new address in a known block counts on the block, and on the count the new networks share: 2 of 5
        expect(send(limit, '10.0.0.2', 2)).toBe(2);
        // The new networks share the rest: a request whose address and block are both new counts there once
        expect(send(limit, '192.0.2.1', 2) + send(limit, '198.51.100.1', 5)).toBe(3);
        // The next day starts from nothing, and keeps every network again
        expect(send(limit, '192.0.2.1', 4, Date.UTC(2026, 11, 6))).toBe(3);
    });

    it("forgets a past day's counts when asked, as every request asks it, and keeps today's", () => {
        const limit = new InstanceLimit();
        send(limit, '203.0.113.7', 2);
        limit.forget(noon + HOUR_S * 1000);
        expect(limit.kept).toBe(2);
        limit.forget(Date.UTC(2026, 11, 6));
        expect(limit.kept).toBe(0);
    });

    it('a refused request counts nothing', () => {
        const limit = new InstanceLimit();
        send(limit, '203.0.113.7', INSTANCE_LIMITS.perAddressDay + 50);
        // The block counted only what got through: its other addresses still have room
        expect(send(limit, '203.0.113.9', INSTANCE_LIMITS.perAddressDay)).toBe(INSTANCE_LIMITS.perAddressDay);
    });
});
