import { describe, expect, it } from 'vitest';
import { MINUTE_MS } from './time.ts';
import { STORE_WAIT_MS, TOKEN_MAX_AGE_MS, TOKEN_MIN_AGE_MS } from './api.ts';

// One pin for each rule number of the API, against the text that decides it: a retune breaks the pin and the text, and
// every other test reads the constant.
describe('the API rules', () => {
    it('opens a form token after 3 seconds and closes it after 30 minutes (ADR 0022, ADR 0007)', () => {
        expect(TOKEN_MIN_AGE_MS).toBe(3000);
        expect(TOKEN_MAX_AGE_MS).toBe(30 * MINUTE_MS);
        expect(TOKEN_MAX_AGE_MS).toBe(1_800_000);
    });

    it('waits 5 seconds for each call to the store (docs/api.md, `STORE_WAIT_MS`; no ADR names the number)', () => {
        expect(STORE_WAIT_MS).toBe(5000);
    });
});
