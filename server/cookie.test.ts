import { describe, expect, it } from 'vitest';
import { readCookie, setCookie } from './cookie.ts';
import type { CookieSettings } from './cookie.ts';
import { sameSignature, sign } from './sign.ts';

const key = Buffer.alloc(32, 1);
const newKey = Buffer.alloc(32, 2);
const settings: CookieSettings = { name: '__Host-fish', secure: true, key };
const id = '0b6f3a52-4d7e-4c8a-9f1e-2a3b4c5d6e7f';

/** The cookie header a browser sends back after `setCookie`. */
const sent = (from: CookieSettings) => setCookie(id, from).split(';')[0] ?? '';

describe('sign', () => {
    it('signs with HMAC-SHA256 in base64url, one signature per key', () => {
        expect(sign(key, 'v1.x')).toMatch(/^[\w-]{43}$/);
        expect(sign(key, 'v1.x')).not.toBe(sign(newKey, 'v1.x'));
    });

    it('compares signatures of any length without throwing', () => {
        expect(sameSignature('abc', 'abc')).toBe(true);
        expect(sameSignature('abc', 'abd')).toBe(false);
        expect(sameSignature('abc', 'abcd')).toBe(false);
        expect(sameSignature('', '')).toBe(true);
    });
});

describe('setCookie', () => {
    it('sets a host-only cookie for 400 days, out of reach of scripts and other sites', () => {
        expect(setCookie(id, settings)).toBe(
            `__Host-fish=v1.${id}.${sign(key, `v1.${id}`)}; Max-Age=34560000; Path=/; HttpOnly; SameSite=Strict; Secure`
        );
    });

    it('leaves Secure out on the local API only', () => {
        expect(setCookie(id, { name: 'fish', secure: false, key })).not.toContain('Secure');
    });
});

describe('readCookie', () => {
    it('reads the fish of a cookie it signed, among other cookies', () => {
        expect(readCookie(sent(settings), settings)).toEqual({ id, resign: false });
        expect(readCookie(`theme=dark; ${sent(settings)}; x=1`, settings)).toEqual({ id, resign: false });
    });

    it('takes the previous key while the key rotates, and asks to sign the cookie again', () => {
        const rotating = { ...settings, key: newKey, previousKey: key };
        expect(readCookie(sent(settings), rotating)).toEqual({ id, resign: true });
        expect(readCookie(sent(rotating), rotating)).toEqual({ id, resign: false });
    });

    it.each([
        ['no header', null],
        ['no such cookie', 'theme=dark'],
        ['another name', sent(settings).replace('__Host-fish', 'fish')],
        ['another key', sent({ ...settings, key: newKey })],
        ['a changed id', sent(settings).replace(id, id.replace('0b6f', '1b6f'))],
        ['a changed signature', `${sent(settings).slice(0, -1)}${sent(settings).endsWith('A') ? 'E' : 'A'}`],
        ['another version', sent(settings).replace('=v1.', '=v2.')],
        ['an extra part', `${sent(settings)}.x`],
        ['no signature', `__Host-fish=v1.${id}`],
        ['an id that is not a fish id', `__Host-fish=v1.nemo.${sign(key, 'v1.nemo')}`]
    ])('refuses %s', (_label, header) => {
        expect(readCookie(header, settings)).toBeUndefined();
    });

    it('refuses a cookie of the previous key once the rotation is over', () => {
        expect(readCookie(sent(settings), { ...settings, key: newKey })).toBeUndefined();
    });
});
