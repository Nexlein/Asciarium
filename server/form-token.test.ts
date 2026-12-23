import { describe, expect, it } from 'vitest';
import { TOKEN_MAX_AGE_MS, TOKEN_MIN_AGE_MS } from '../shared/api.ts';
import { checkToken, issueToken } from './form-token.ts';
import { sign } from './sign.ts';

const key = Buffer.alloc(32, 3);
const issuedAt = Date.UTC(2026, 11, 5, 12);

describe('form token', () => {
    it('is v1, the time it was issued, a random nonce and a signature', () => {
        const token = issueToken(key, issuedAt);
        expect(token).toMatch(new RegExp(`^v1\\.${issuedAt}\\.[\\w-]{22}\\.[\\w-]{43}$`));
        expect(issueToken(key, issuedAt)).not.toBe(token);
    });

    it('gives its nonce from 3 seconds to 30 minutes after it was issued', () => {
        const token = issueToken(key, issuedAt);
        const nonce = token.split('.')[2];
        expect(checkToken(token, key, issuedAt + TOKEN_MIN_AGE_MS)).toBe(nonce);
        expect(checkToken(token, key, issuedAt + TOKEN_MAX_AGE_MS)).toBe(nonce);
    });

    it.each([
        ['too fresh: a bot sends at once', TOKEN_MIN_AGE_MS - 1],
        ['too old', TOKEN_MAX_AGE_MS + 1],
        ['from the future', -1000]
    ])('refuses a token %s', (_label, age) => {
        expect(checkToken(issueToken(key, issuedAt), key, issuedAt + age)).toBeUndefined();
    });

    it.each([
        ['another key', () => issueToken(Buffer.alloc(32, 4), issuedAt)],
        ['a changed time', () => issueToken(key, issuedAt).replace(String(issuedAt), String(issuedAt + 1))],
        [
            'a changed signature',
            () => {
                const token = issueToken(key, issuedAt);
                // The last character of a signature can be A: change it to something else
                return `${token.slice(0, -1)}${token.endsWith('A') ? 'E' : 'A'}`;
            }
        ],
        ['a signed token of another shape', () => `v1.${issuedAt}.x.${sign(key, `v1.${issuedAt}.x`)}`],
        ['another version', () => issueToken(key, issuedAt).replace(/^v1/, 'v2')],
        ['not a string', () => 42],
        ['a list holding a token: it would read as the token itself', () => [issueToken(key, issuedAt)]],
        ['nothing', () => undefined]
    ])('refuses %s', (_label, make) => {
        // Inside the window, for a time changed by a millisecond too: only the signature can refuse it
        expect(checkToken(make(), key, issuedAt + TOKEN_MIN_AGE_MS + 1000)).toBeUndefined();
    });
});
