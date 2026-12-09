import { describe, expect, it } from 'vitest';
import { clientNetworks, hashNetwork, networksOf, utcDay, utcHour } from './network.ts';

const key = Buffer.alloc(32, 5);

describe('networksOf', () => {
    it.each([
        ['203.0.113.7', '203.0.113.7', '203.0.113.0/24'],
        [' 203.0.113.7 ', '203.0.113.7', '203.0.113.0/24'],
        ['::ffff:203.0.113.7', '203.0.113.7', '203.0.113.0/24'],
        ['0:0:0:0:0:ffff:203.0.113.7', '203.0.113.7', '203.0.113.0/24'],
        ['::ffff:cb00:7107', '203.0.113.7', '203.0.113.0/24'],
        ['::FFFF:CB00:7107', '203.0.113.7', '203.0.113.0/24'],
        ['2001:db8:aa:bb:1:2:3:4', '2001:db8:aa:bb::/64', '2001:db8:aa::/48'],
        ['2001:DB8:AA:BB::1', '2001:db8:aa:bb::/64', '2001:db8:aa::/48'],
        ['2001:0db8:00aa:00bb:0000:0000:0000:0001', '2001:db8:aa:bb::/64', '2001:db8:aa::/48'],
        ['2001:db8::1', '2001:db8:0:0::/64', '2001:db8:0::/48'],
        ['::1', '0:0:0:0::/64', '0:0:0::/48'],
        // Only ::ffff:0:0/96 is IPv4: a one in the first or the fifth group keeps it an IPv6 address
        ['1:0:0:0:0:ffff:cb00:7107', '1:0:0:0::/64', '1:0:0::/48'],
        ['0:0:0:0:1:ffff:cb00:7107', '0:0:0:0::/64', '0:0:0::/48'],
        ['64:ff9b::203.0.113.7', '64:ff9b:0:0::/64', '64:ff9b:0::/48']
    ])('%s: address %s, block %s', (ip, address, block) => {
        expect(networksOf(ip)).toEqual({ address, block });
    });

    it('keeps one /64 for every address a connection holds, and one /48 for its neighbours', () => {
        expect(networksOf('2001:db8:aa:bb::1')).toEqual(networksOf('2001:db8:aa:bb:ffff:ffff:ffff:ffff'));
        expect(networksOf('2001:db8:aa:bb::1').block).toBe(networksOf('2001:db8:aa:cc::1').block);
        expect(networksOf('2001:db8:aa:bb::1').address).not.toBe(networksOf('2001:db8:aa:cc::1').address);
    });

    it.each([
        [undefined],
        [null],
        [''],
        ['not an ip'],
        ['203.0.113.300'],
        ['fe80::1%eth0'],
        ['1:2:3:4:5:6:7:8:9'],
        ['1::2::3']
    ])('puts an unreadable address (%s) in one shared network', (ip) => {
        expect(networksOf(ip)).toEqual({ address: 'unknown', block: 'unknown' });
    });
});

describe('clientNetworks', () => {
    it('reads the address Vercel sets, the first of a list', () => {
        const request = new Request('https://x.test', {
            headers: { 'x-vercel-forwarded-for': '203.0.113.7, 10.0.0.1' }
        });
        expect(clientNetworks(request).address).toBe('203.0.113.7');
    });

    it('never reads x-forwarded-for, which a client can send', () => {
        const request = new Request('https://x.test', { headers: { 'x-forwarded-for': '203.0.113.7' } });
        expect(clientNetworks(request).address).toBe('unknown');
    });
});

describe('hashNetwork', () => {
    const noon = Date.UTC(2026, 11, 5, 12);

    it('keeps no part of the address', () => {
        const hash = hashNetwork(key, '203.0.113.7', noon);
        expect(hash).toMatch(/^[\w-]{22}$/);
        expect(hash).not.toContain('203');
    });

    it('is the same all through a UTC day, and another the next day', () => {
        expect(hashNetwork(key, '203.0.113.7', noon)).toBe(
            hashNetwork(key, '203.0.113.7', Date.UTC(2026, 11, 5, 23, 59))
        );
        expect(hashNetwork(key, '203.0.113.7', noon)).not.toBe(hashNetwork(key, '203.0.113.7', Date.UTC(2026, 11, 6)));
    });

    it('differs from one key and one network to another', () => {
        expect(hashNetwork(key, '203.0.113.7', noon)).not.toBe(hashNetwork(Buffer.alloc(32, 6), '203.0.113.7', noon));
        expect(hashNetwork(key, '203.0.113.7', noon)).not.toBe(hashNetwork(key, '203.0.113.8', noon));
    });

    it('names UTC days and hours', () => {
        expect(utcDay(Date.UTC(2026, 11, 5, 23, 30))).toBe('2026-12-05');
        expect(utcHour(Date.UTC(2026, 11, 5, 23, 30))).toBe('2026-12-05T23');
    });
});
