import { describe, expect, it } from 'vitest';
import { GET } from '../api/health.ts';

describe('GET /api/health', () => {
    it('answers ok as JSON, never from a cache', async () => {
        const response = GET();
        expect(response.status).toBe(200);
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        expect(response.headers.get('Content-Type')).toMatch(/^application\/json/);
        expect(await response.json()).toEqual({ status: 'ok' });
    });
});
