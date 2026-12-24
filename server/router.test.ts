import { afterEach, describe, expect, it, vi } from 'vitest';
import { InstanceLimit } from './instance-limit.ts';
import { answer } from './router.ts';
import { INSTANCE_LIMITS } from './rules.ts';
import { SEARCHES } from './serve.ts';
import { WatchedStore } from './routes/fixtures.ts';
import type { SettingsResult } from './settings.ts';
import { readSettings, testSettings } from './settings.ts';
import { MemoryStore } from './store/memory.ts';
import { SITE } from '../shared/site.ts';

const read = (): SettingsResult => ({ ok: true, settings: testSettings(new MemoryStore(), [SITE], '__Host-fish') });
const call = (path: string, method = 'GET') => answer(new Request(`${SITE}${path}`, { method }), read);
/** A GET from one address, for the count per network. */
const from = (path: string) =>
    answer(new Request(`${SITE}${path}`, { headers: { 'x-vercel-forwarded-for': '198.51.100.77' } }), read);

/** A GET from another address, whose count no other test fills. */
const at = (path: string) =>
    answer(new Request(`${SITE}${path}`, { headers: { 'x-vercel-forwarded-for': '192.0.2.18' } }), read);

/** Production with a form key too short to be one. */
const broken = () => readSettings({ VERCEL_ENV: 'production', ASCIARIUM_FORM_KEY: 'too-short-to-be-a-key' });

describe('the router', () => {
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('answers each route with its handler', async () => {
        expect(await (await call('/api/health')).json()).toEqual({ status: 'ok' });
        expect(await (await call('/api/fish')).json()).toEqual({ fish: [] });
        expect(await (await call('/api/me')).json()).toEqual({ status: 'none' });
        expect(await (await call('/api/form-token')).json()).toEqual({ token: expect.stringMatching(/^v1\./) });
        // A fish by its number, none swimming with it; past /api/fish/, anything else is no number
        const found = await call('/api/fish/0');
        expect(found.status).toBe(404);
        expect(await found.json()).toEqual({ error: 'not-found' });
        expect(found.headers.get('Cache-Control')).toBe('s-maxage=15, stale-while-revalidate=45');
        const deeper = await call('/api/fish/a/b');
        expect(deeper.status).toBe(404);
        expect(deeper.headers.get('Cache-Control')).toBe('no-store');
        // A search, none swimming with that link; past /api/search/, anything else is no search
        const searched = await call('/api/search/name/nexlein');
        expect(await searched.json()).toEqual({ fish: [] });
        expect((await call('/api/search/name')).status).toBe(404);
        // A write with no Origin reaches the route, which refuses it
        expect((await call('/api/report', 'POST')).status).toBe(403);
    });

    it.each(['/api/nope', '/api/fish/', '/api/fish.ts', '/api/', '/api/fishy/1', '/api/search/', '/api/search'])(
        'answers 404 not-found for %s, an address no route has',
        async (path) => {
            const response = await call(path);
            expect(response.status).toBe(404);
            expect(await response.json()).toEqual({ error: 'not-found' });
        }
    );

    it.each([
        ['/api/report', 'GET', 'POST'],
        ['/api/fish', 'PUT', 'GET, POST'],
        ['/api/health', 'POST', 'GET'],
        ['/api/fish/0', 'POST', 'GET'],
        ['/api/search/name/nexlein', 'POST', 'GET'],
        ['/api/me', 'constructor', 'GET, PATCH']
    ])('answers 405 to %s %s, with the methods it takes', async (path, method, allowed) => {
        const response = await call(path, method);
        expect(response.status).toBe(405);
        expect(response.headers.get('allow')).toBe(allowed);
        expect(await response.text()).toBe('');
    });

    it('counts every route against the network, health too, before the route runs', async () => {
        for (let sent = 0; sent < INSTANCE_LIMITS.perAddressDay; sent += 1) {
            await from('/api/form-token');
        }
        expect((await from('/api/form-token')).status).toBe(429);
        expect((await from('/api/health')).status).toBe(429);
    });

    it("forgets a day's searches at the first request of the next UTC day, whatever its route", async () => {
        vi.useFakeTimers({ now: Date.UTC(2027, 0, 5, 9, 0), toFake: ['Date'] });
        await at('/api/search/name/nemo');
        expect(SEARCHES.kept).toBeGreaterThan(0);
        // A day and an hour later, no search since: the next request, of another route, clears them
        vi.setSystemTime(Date.UTC(2027, 0, 6, 10, 0));
        expect(SEARCHES.kept).toBeGreaterThan(0);
        await at('/api/fish');
        expect(SEARCHES.kept).toBe(0);
    });

    it.each([
        ['an address no route has', '/api/no-such', 'GET'],
        ['a method the route does not take', '/api/health', 'POST']
    ])('forgets past days at %s too: every request does', async (_label, path, method) => {
        vi.useFakeTimers({ now: Date.UTC(2027, 0, 5, 9, 0), toFake: ['Date'] });
        const limit = new InstanceLimit();
        const headers = { 'x-vercel-forwarded-for': '192.0.2.18' };
        await answer(new Request(`${SITE}/api/search/name/nemo`, { headers }), read, limit);
        expect(limit.kept).toBeGreaterThan(0);
        expect(SEARCHES.kept).toBeGreaterThan(0);
        vi.setSystemTime(Date.UTC(2027, 0, 6, 10, 0));
        const store = new WatchedStore();
        const watching = (): SettingsResult => ({ ok: true, settings: testSettings(store, [SITE], '__Host-fish') });
        const response = await answer(new Request(`${SITE}${path}`, { method }), watching, limit);
        expect(response.status).toBeGreaterThanOrEqual(404);
        expect(limit.kept).toBe(0);
        expect(SEARCHES.kept).toBe(0);
        expect(store.forgotten).toEqual([Date.UTC(2027, 0, 6, 10, 0)]);
    });

    it('still answers an address no route has when production lacks a setting', async () => {
        expect((await answer(new Request(`${SITE}/api/no-such`), broken)).status).toBe(404);
    });

    it('answers health in its own shape when production lacks a setting, and logs its name only', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const response = await answer(new Request(`${SITE}/api/health`), broken);
        expect(response.status).toBe(500);
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        expect(await response.json()).toEqual({ status: 'misconfigured' });
        expect(String(log.mock.calls[0]?.[0])).toContain('ASCIARIUM_FORM_KEY');
        expect(String(log.mock.calls[0]?.[0])).not.toContain('too-short-to-be-a-key');
    });
});
