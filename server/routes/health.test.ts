import { afterEach, describe, expect, it, vi } from 'vitest';
import { readSettings } from '../settings.ts';
import { newFish } from '../store/contract.ts';
import { StoreUnavailable } from '../store/store.ts';
import { NOW, request, watched, WatchedStore } from './fixtures.ts';
import { health } from './health.ts';

const check = (store = new WatchedStore(), path = '/api/health') =>
    health(request(path), { ok: true, settings: watched(store).settings });

describe('GET /api/health', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('answers ok, kept at the edge 5 minutes', async () => {
        const response = await check();
        expect(response.status).toBe(200);
        expect(response.headers.get('Cache-Control')).toBe('s-maxage=300');
        expect(await response.json()).toEqual({ status: 'ok' });
    });

    it('says moderation while a fish waits for the owner, and nothing more', async () => {
        const store = new WatchedStore();
        const fish = await store.inner.create(newFish());
        const hide = { reporter: 'r', block: 'b', blockYesterday: 'y', now: NOW, windowMs: 1, toHide: 1 };
        await store.inner.report({ target: fish.id, autoHidePerDay: 5, ...hide });
        const response = await check(store);
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ status: 'moderation' });
    });

    it.each([
        ['does not answer', new StoreUnavailable('Upstash did not answer')],
        ['fails', new Error('Redis: ERR unknown command')]
    ])('answers 503 unavailable, kept by no cache, when the store %s', async (_label, error) => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        class Broken extends WatchedStore {
            override needsOwner(): Promise<boolean> {
                return Promise.reject(error);
            }
        }
        const response = await check(new Broken());
        expect(response.status).toBe(503);
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        expect(await response.json()).toEqual({ status: 'unavailable' });
    });

    it('answers 500 misconfigured when production lacks a setting, and logs its name only', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const result = readSettings({ VERCEL_ENV: 'production', ASCIARIUM_FORM_KEY: 'too-short-to-be-a-key' });
        const response = await health(request('/api/health'), result);
        expect(response.status).toBe(500);
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        expect(await response.json()).toEqual({ status: 'misconfigured' });
        expect(String(log.mock.calls[0]?.[0])).toContain('ASCIARIUM_FORM_KEY');
        expect(String(log.mock.calls[0]?.[0])).not.toContain('too-short-to-be-a-key');
    });

    it('refuses a query string, which would get past the edge cache, without a store call', async () => {
        const store = new WatchedStore();
        const response = await check(store, '/api/health?now');
        expect(response.status).toBe(400);
        expect(store.calls).toEqual([]);
    });
});
