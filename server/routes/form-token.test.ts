import { describe, expect, it } from 'vitest';
import type { FormToken } from '../../shared/api.ts';
import { checkToken } from '../form-token.ts';
import { NOW, request, watched } from './fixtures.ts';
import { formToken } from './form-token.ts';

describe('GET /api/form-token', () => {
    it('gives a token that works from 3 seconds on, kept by no cache, without a store call', async () => {
        const { settings, store } = watched();
        const response = formToken(request('/api/form-token'), settings, NOW);
        expect(response.status).toBe(200);
        expect(response.headers.get('Cache-Control')).toBe('private, no-store');
        const { token } = (await response.json()) as FormToken;
        expect(checkToken(token, settings.formKey, NOW + 2999)).toBeUndefined();
        expect(checkToken(token, settings.formKey, NOW + 3000)).toEqual(expect.any(String));
        expect(store.calls).toEqual([]);
    });
});
