import { afterEach, describe, expect, it, vi } from 'vitest';
import { json } from './http.ts';
import { InstanceLimit } from './instance-limit.ts';
import { request, watched } from './routes/fixtures.ts';
import { INSTANCE_LIMITS } from './rules.ts';
import { serve } from './serve.ts';
import { readSettings } from './settings.ts';
import { StoreUnavailable } from './store/store.ts';

describe('serve', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('runs a route with the settings and the time of the request', async () => {
        const { settings } = watched();
        const before = Date.now();
        let seen: number | undefined;
        const response = await serve(
            request('/api/x'),
            (_request, current, now) => {
                seen = now;
                return json({ same: current === settings });
            },
            { read: () => ({ ok: true, settings }) }
        );
        expect(await response.json()).toEqual({ same: true });
        expect(seen).toBeGreaterThanOrEqual(before);
        expect(seen).toBeLessThanOrEqual(Date.now());
    });

    it("counts the client's network before the route, and answers 429 past its day", async () => {
        const { settings } = watched();
        const route = vi.fn(() => json({}));
        const limit = new InstanceLimit();
        const read = () => ({ ok: true, settings }) as const;
        for (let sent = 0; sent < INSTANCE_LIMITS.perAddressDay; sent += 1) {
            // oxlint-disable-next-line no-await-in-loop -- the requests are counted in the order they come
            await serve(request('/api/x'), route, { read, limit });
        }
        const refused = await serve(request('/api/x'), route, { read, limit });
        expect(refused.status).toBe(429);
        expect(await refused.json()).toEqual({ error: 'too-many' });
        expect(route).toHaveBeenCalledTimes(INSTANCE_LIMITS.perAddressDay);
    });

    it('first has the store forget what it kept past its window, for a request it then refuses too', async () => {
        const { settings, store } = watched();
        const read = () => ({ ok: true, settings }) as const;
        const before = Date.now();
        await serve(request('/api/x'), () => json({}), { read, limit: new InstanceLimit() });
        const none = new InstanceLimit({ ...INSTANCE_LIMITS, perAddressDay: 0 });
        expect((await serve(request('/api/x'), () => json({}), { read, limit: none })).status).toBe(429);
        expect(store.forgotten).toHaveLength(2);
        expect(store.forgotten[0]).toBeGreaterThanOrEqual(before);
        expect(store.calls).toEqual([]);
    });

    it('answers 500 when production lacks a setting, and logs its name only', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const route = vi.fn(() => json({}));
        const response = await serve(request('/api/x'), route, {
            read: () => readSettings({ VERCEL_ENV: 'production', KV_REST_API_TOKEN: 'secret-token-value' })
        });
        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({ error: 'server-error' });
        expect(route).not.toHaveBeenCalled();
        expect(String(log.mock.calls[0]?.[0])).toContain('KV_REST_API_URL');
        expect(String(log.mock.calls[0]?.[0])).not.toContain('secret-token-value');
    });

    it.each([
        ['503 when the store does not answer', new StoreUnavailable('no answer'), 503, 'unavailable'],
        ['500 when anything else breaks', new Error('Redis: ERR'), 500, 'server-error']
    ])('answers %s', async (_label, error, status, code) => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const { settings } = watched();
        const response = await serve(request('/api/x'), () => Promise.reject(error), {
            read: () => ({ ok: true, settings })
        });
        expect(response.status).toBe(status);
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        expect(await response.json()).toEqual({ error: code });
    });
});
