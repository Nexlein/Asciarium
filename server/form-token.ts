// The form token: `v1.<issued at, ms>.<nonce>.<HMAC>` with the form key ([ADR 0007](../docs/adr/0007-no-captcha.md)).
// Issued without Redis when the form opens; valid inside the window of shared/api.ts; the store spends each nonce once.
import { randomBytes } from 'node:crypto';
import { TOKEN_MAX_AGE_MS, TOKEN_MIN_AGE_MS } from '../shared/api.ts';
import { sameSignature, sign } from './sign.ts';

const TOKEN = /^v1\.(\d{13})\.([\w-]{22})\.([\w-]{43})$/;

export function issueToken(key: Uint8Array, now = Date.now()): string {
    const body = `v1.${now}.${randomBytes(16).toString('base64url')}`;
    return `${body}.${sign(key, body)}`;
}

/** The nonce of a token that is well signed and neither too fresh nor too old, or undefined. */
export function checkToken(token: unknown, key: Uint8Array, now = Date.now()): string | undefined {
    if (typeof token !== 'string') return undefined;
    const [, issuedAt = '', nonce = '', signature = ''] = TOKEN.exec(token) ?? [];
    if (!sameSignature(signature, sign(key, `v1.${issuedAt}.${nonce}`))) return undefined;
    const age = now - Number(issuedAt);
    return age >= TOKEN_MIN_AGE_MS && age <= TOKEN_MAX_AGE_MS ? nonce : undefined;
}
