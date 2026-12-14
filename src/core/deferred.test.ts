import { describe, expect, it } from 'vitest';
import { deferred } from './deferred.ts';

describe('deferred', () => {
    it('settles the promise when resolved from outside', async () => {
        const { promise, resolve } = deferred();
        let settled = false;
        void promise.then(() => (settled = true));
        await Promise.resolve();
        expect(settled).toBe(false);
        resolve();
        await promise;
        expect(settled).toBe(true);
    });
});
