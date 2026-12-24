import { afterEach, describe, expect, it, vi } from 'vitest';
import { StoreUnavailable } from '../store/store.ts';
import { NOW, request, watched, WatchedStore } from './fixtures.ts';
import { health, misconfigured } from './health.ts';
import { newFish } from '../../tests/fixtures.ts';

const check = (store = new WatchedStore(), path = '/api/health') => health(request(path), watched(store).settings, NOW);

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
        await store.inner.hide(fish.id);
        const response = await check(store);
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ status: 'moderation' });
    });

    it.each([
        ['does not answer', new StoreUnavailable('Upstash did not answer')],
        ['fails', new Error('Redis: ERR unknown command')]
    ])('answers 503 unavailable, kept by no cache, and logs why, when the store %s', async (_label, error) => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        class Broken extends WatchedStore {
            override needsOwner(): Promise<boolean> {
                return Promise.reject(error);
            }
        }
        const response = await check(new Broken());
        expect(response.status).toBe(503);
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        expect(await response.json()).toEqual({ status: 'unavailable' });
        expect(log.mock.calls).toEqual([[error]]);
    });

    it('answers 503 full, kept by no cache and at no command, while this instance saw the store refuse a write for its size', async () => {
        class Full extends WatchedStore {
            override writesRefused(now: number): boolean {
                return now === NOW;
            }
        }
        const store = new Full();
        const response = await check(store);
        expect(response.status).toBe(503);
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        expect(await response.json()).toEqual({ status: 'full' });
        expect(store.calls).toEqual([]);
    });

    it('answers 500 misconfigured, kept by no cache, when a production setting is missing', async () => {
        const response = misconfigured();
        expect(response.status).toBe(500);
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        expect(await response.json()).toEqual({ status: 'misconfigured' });
    });

    it('refuses a query string, which would get past the edge cache, without a store call', async () => {
        const store = new WatchedStore();
        const response = await check(store, '/api/health?now');
        expect(response.status).toBe(400);
        expect(store.calls).toEqual([]);
    });
});
