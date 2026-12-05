import { describe, expect, it } from 'vitest';
import { answer } from './router.ts';
import { INSTANCE_LIMITS } from './rules.ts';
import type { SettingsResult } from './settings.ts';
import { testSettings } from './settings.ts';
import { MemoryStore } from './store/memory.ts';

const SITE = 'https://asciarium.nexlein.dev';
const read = (): SettingsResult => ({ ok: true, settings: testSettings(new MemoryStore(), [SITE], '__Host-fish') });
const call = (path: string, method = 'GET') => answer(new Request(`${SITE}${path}`, { method }), read);
/** A GET from one address, for the count per network. */
const from = (path: string) =>
    answer(new Request(`${SITE}${path}`, { headers: { 'x-vercel-forwarded-for': '198.51.100.77' } }), read);

describe('the router', () => {
    it('answers each route with its handler', async () => {
        expect(await (await call('/api/health')).json()).toEqual({ status: 'ok' });
        expect(await (await call('/api/fish')).json()).toEqual({ fish: [] });
        expect(await (await call('/api/me')).json()).toEqual({ status: 'none' });
        expect(await (await call('/api/form-token')).json()).toEqual({ token: expect.stringMatching(/^v1\./) });
        // A write with no Origin reaches the route, which refuses it
        expect((await call('/api/report', 'POST')).status).toBe(403);
    });

    it.each(['/api/nope', '/api/fish/', '/api/fish.ts', '/api/', '/api/fish/1'])(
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
        ['/api/me', 'constructor', 'GET']
    ])('answers 405 to %s %s, with the methods it takes', async (path, method, allowed) => {
        const response = await call(path, method);
        expect(response.status).toBe(405);
        expect(response.headers.get('allow')).toBe(allowed);
        expect(await response.text()).toBe('');
    });

    it('counts every route but health against the network, before the route runs', async () => {
        for (let sent = 0; sent < INSTANCE_LIMITS.perAddressHour; sent += 1) {
            // oxlint-disable-next-line no-await-in-loop -- the count follows the order requests come in
            await from('/api/form-token');
        }
        expect((await from('/api/form-token')).status).toBe(429);
        expect((await from('/api/health')).status).toBe(200);
    });
});
