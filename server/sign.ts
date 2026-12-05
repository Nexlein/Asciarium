// Signatures for the cookie and the form token, and the network hash: HMAC-SHA256, one key per purpose
// ([ADR 0003](../docs/adr/0003-one-fish-per-browser-signed-cookie.md), [ADR 0007](../docs/adr/0007-no-captcha.md)).
import { createHmac, timingSafeEqual } from 'node:crypto';

/** The HMAC-SHA256 of a message, in base64url. */
export function sign(key: Uint8Array, message: string): string {
    return createHmac('sha256', key).update(message).digest('base64url');
}

/** Whether a signature from a request matches the expected one, in constant time. */
export function sameSignature(given: string, expected: string): boolean {
    const a = Buffer.from(given);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
}
