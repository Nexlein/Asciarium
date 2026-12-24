import { describe, expect, it } from 'vitest';
import { LIST_SIZE, STORE_WAIT_MS, TOKEN_MAX_AGE_MS, TOKEN_MIN_AGE_MS } from './api.ts';

// One pin for each rule number of the API, against the text that decides it, as a literal: a retune breaks the pin and
// the text, and every other test (server/form-token.test.ts included) reads the constant.
describe('the API rules', () => {
    it('opens a form token after 3 seconds and closes it after 30 minutes (ADR 0022, ADR 0007)', () => {
        expect(TOKEN_MIN_AGE_MS).toBe(3000);
        expect(TOKEN_MAX_AGE_MS).toBe(1_800_000);
    });

    it('lists 60 fish (ADR 0002)', () => {
        expect(LIST_SIZE).toBe(60);
    });

    it('waits 5 seconds for each call to the store (docs/api.md, `STORE_WAIT_MS`; no ADR names the number)', () => {
        expect(STORE_WAIT_MS).toBe(5000);
    });
});
