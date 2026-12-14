import { describe, expect, it } from 'vitest';
import { STORE_WAIT_MS } from './api.ts';

// A pin for the API's number that no behaviour test proves, against the text that decides it: a retune breaks the pin
// and the text, and every other test reads the constant. The form token's window: server/form-token.test.ts.
describe('the API rules', () => {
    it('waits 5 seconds for each call to the store (docs/api.md, `STORE_WAIT_MS`; no ADR names the number)', () => {
        expect(STORE_WAIT_MS).toBe(5000);
    });
});
