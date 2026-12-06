import { describe, expect, it } from 'vitest';
import { InstanceLimit } from './instance-limit.ts';
import { networksOf } from './network.ts';
import { INSTANCE_LIMITS } from './rules.ts';

const key = Buffer.alloc(32, 3);
const noon = Date.UTC(2026, 11, 5, 12, 30);

/** Sends `count` requests from an address; answers how many got through. */
function send(limit: InstanceLimit, ip: string, count: number, now = noon): number {
    let through = 0;
    for (let sent = 0; sent < count; sent += 1) if (!limit.admit(networksOf(ip), key, now)) through += 1;
    return through;
}

describe('InstanceLimit', () => {
    it('lets an address send its hour, then says when the hour ends', () => {
        const limit = new InstanceLimit();
        expect(send(limit, '203.0.113.7', INSTANCE_LIMITS.perAddressHour)).toBe(INSTANCE_LIMITS.perAddressHour);
        const refused = limit.admit(networksOf('203.0.113.7'), key, noon);
        expect(refused?.status).toBe(429);
        expect(refused?.headers.get('Retry-After')).toBe('1800');
        expect(send(limit, '203.0.113.8', 1)).toBe(1);
        expect(send(limit, '203.0.113.7', 1, Date.UTC(2026, 11, 5, 13))).toBe(1);
    });

    it('counts an IPv6 /64 as one address, and a /48 as one block', () => {
        const limit = new InstanceLimit();
        const perAddress = INSTANCE_LIMITS.perAddressHour;
        expect(send(limit, '2001:db8:aa:1::1', perAddress / 2) + send(limit, '2001:db8:aa:1::2', perAddress)).toBe(
            perAddress
        );
        let through = perAddress;
        for (let subnet = 2; through < INSTANCE_LIMITS.perBlockHour + 10; subnet += 1) {
            through += send(limit, `2001:db8:aa:${subnet.toString(16)}::1`, perAddress);
            if (subnet > 100) break;
        }
        expect(through).toBe(INSTANCE_LIMITS.perBlockHour);
        expect(send(limit, '2001:db8:ab::1', 1)).toBe(1);
    });

    // A hundred thousand networks hashed: 20 seconds leave room for a slow runner
    it('past the networks it keeps in an hour, counts only those it has seen: a known block still holds', () => {
        const limit = new InstanceLimit();
        // Each request from its own /24 keeps two networks: its address and its block
        let through = 0;
        for (let at = 0; at < INSTANCE_LIMITS.networksKept / 2; at += 1) {
            through += send(limit, `10.${(at >> 8) & 255}.${at & 255}.1`, 1);
        }
        expect(through).toBe(INSTANCE_LIMITS.networksKept / 2);
        const { perAddressHour, perBlockHour } = INSTANCE_LIMITS;
        // A network it has not seen is not counted: the memory stays small
        expect(send(limit, '192.0.2.1', perAddressHour + 1)).toBe(perAddressHour + 1);
        // A known address still counts
        expect(send(limit, '10.0.1.1', perAddressHour)).toBe(perAddressHour - 1);
        // A new address in a known block counts on the block: rotating addresses does not get past it
        expect(send(limit, '10.0.0.2', perBlockHour)).toBe(perBlockHour - 1);
        // The next hour starts from nothing, and counts every network again
        const next = Date.UTC(2026, 11, 5, 13);
        expect(send(limit, '192.0.2.1', perAddressHour + 1, next)).toBe(perAddressHour);
    }, 20_000);

    it('a refused request counts nothing', () => {
        const limit = new InstanceLimit();
        send(limit, '203.0.113.7', INSTANCE_LIMITS.perAddressHour + 50);
        // The block counted only what got through: its other addresses still have room
        expect(send(limit, '203.0.113.9', INSTANCE_LIMITS.perAddressHour)).toBe(INSTANCE_LIMITS.perAddressHour);
    });
});
