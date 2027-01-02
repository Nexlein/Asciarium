// What every test shares, whatever it runs in (unit tests, store contract, local API, browser tests): one place, so
// the tests cannot drift apart.
import type { Fish, FishParts } from '../shared/fish.ts';
import type { Member } from '../src/tank/world/school/cast.ts';

/** The fish the tests make when its parts are not what they test: name it Nemo. */
export const NEMO: FishParts = {
    tail: '><',
    body: '(',
    eye: '°',
    size: 3,
    colours: { tail: 30, body: 200, eye: 'ink' }
};

/** A fish for a store to number: a new id each time, made at noon UTC on 5 December 2026. */
export function newFish(name = 'Nemo'): Omit<Fish, 'number'> {
    return { id: crypto.randomUUID(), name, ...NEMO, createdAt: '2026-12-05T12:00:00.000Z' };
}

/** Fish number `n`, as the API sends it: named "Fish n", its id made from its number. */
export function numbered(n: number): Fish {
    return {
        ...NEMO,
        id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
        number: n,
        name: `Fish ${n}`,
        createdAt: '2026-12-06T09:30:00.000Z'
    };
}

/** The owner's fish (shared/owner.ts), named and coloured as on the site. The tests that need ordinary fish only leave
 * #0 out: it has a look and visits of its own. */
export const OWNERS: Fish = {
    ...numbered(0),
    name: 'Nexlein',
    body: '{',
    colours: { tail: 63, body: 'ink', eye: 63 }
};

/** A fish of several colours, for the docs' example of the picture a link shows (scripts/fish-picture.ts). */
export const EXAMPLE: Fish = {
    ...numbered(42),
    name: 'Nemo',
    tail: ']<',
    body: '{',
    eye: '*',
    size: 3,
    colours: { tail: 80, body: 290, eye: 20 }
};

/** What `GET /api/fish` sends: the latest `count` fish, the highest number first, up to `top`. */
export function latest(count: number, top = count - 1): Fish[] {
    return Array.from({ length: count }, (_, i) => numbered(top - i));
}

/** The latest `count` fish, all ordinary: down to #1, without the owner's. */
export const ordinary = (count: number): Fish[] => latest(count, count);

/** A member of the tank's cast: this fish on the middle plane, nobody's own, not the newest, neither hidden nor
 * reported, unless `changes` say so. */
export function member(fish: Fish, changes: Partial<Omit<Member, 'fish'>> = {}): Member {
    return { fish, depth: 1, own: false, newest: false, hidden: false, reported: false, ...changes };
}

/** Whether rows are pixel art (src/tank/pixel-art/rows.ts): all one width, of these letters and clear pixels,
 * something drawn. */
export function isDrawing(rows: readonly string[], letters = 'old'): boolean {
    const allowed = new RegExp(`^[${letters}.]+$`);
    const width = rows[0]?.length;
    return (
        width !== undefined &&
        rows.every((row) => row.length === width && allowed.test(row)) &&
        rows.some((row) => row.replaceAll('.', '') !== '')
    );
}

/** A 53-bit hash of a string (cyrb53), as hex: for the tests that pin what a seed gives. */
export function hash(text: string, h1 = 0xde_ad_be_ef, h2 = 0x41_c6_ce_57): string {
    for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        h1 = Math.imul(h1 ^ code, 2_654_435_761);
        h2 = Math.imul(h2 ^ code, 1_597_334_677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2_246_822_507) ^ Math.imul(h2 ^ (h2 >>> 13), 3_266_489_909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2_246_822_507) ^ Math.imul(h1 ^ (h1 >>> 13), 3_266_489_909);
    return (4_294_967_296 * (2_097_151 & h2) + (h1 >>> 0)).toString(16);
}
