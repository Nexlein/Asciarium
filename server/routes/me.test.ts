import { describe, expect, it } from 'vitest';
import { setCookie } from '../cookie.ts';
import { cookieFor, NOW, RemovedStore, request, watched } from './fixtures.ts';
import { me } from './me.ts';
import { newFish } from '../../tests/fixtures.ts';

describe('GET /api/me', () => {
    it('says none to a browser without a cookie, without a store call', async () => {
        const { settings, store } = watched();
        const response = await me(request('/api/me'), settings);
        expect(response.status).toBe(200);
        expect(response.headers.get('Cache-Control')).toBe('private, no-store');
        expect(response.headers.get('Set-Cookie')).toBeNull();
        expect(await response.json()).toEqual({ status: 'none' });
        expect(store.calls).toEqual([]);
    });

    it('says none to a forged cookie, without a store call', async () => {
        const { settings, store } = watched();
        const forged = `__Host-fish=v1.${crypto.randomUUID()}.${'A'.repeat(43)}`;
        const response = await me(request('/api/me', { changes: { cookie: forged } }), settings);
        expect(await response.json()).toEqual({ status: 'none' });
        expect(store.calls).toEqual([]);
    });

    it('shows a swimming fish, and renews the cookie', async () => {
        const { settings, store } = watched();
        const fish = await store.inner.create(newFish());
        const response = await me(request('/api/me', { changes: { cookie: cookieFor(fish.id, settings) } }), settings);
        expect(await response.json()).toEqual({ status: 'swimming', fish });
        expect(response.headers.get('Set-Cookie')).toBe(setCookie(fish.id, settings.cookie));
        expect(response.headers.get('Cache-Control')).toBe('private, no-store');
        expect(store.calls).toEqual(['find']);
    });

    it('shows a hidden fish to its maker', async () => {
        const { settings, store } = watched();
        const fish = await store.inner.create(newFish());
        const hide = { reporter: 'r', block: 'b', blockYesterday: 'y', now: NOW, windowMs: 1, toHide: 1 };
        await store.inner.report({ target: fish.id, autoHidePerDay: 5, ...hide });
        const response = await me(request('/api/me', { changes: { cookie: cookieFor(fish.id, settings) } }), settings);
        expect(await response.json()).toEqual({ status: 'hidden', fish });
    });

    it('says removed, and keeps the cookie, when the owner removed the fish', async () => {
        const { settings } = watched(new RemovedStore());
        const id = crypto.randomUUID();
        const response = await me(request('/api/me', { changes: { cookie: cookieFor(id, settings) } }), settings);
        expect(await response.json()).toEqual({ status: 'removed' });
        expect(response.headers.get('Set-Cookie')).toBe(setCookie(id, settings.cookie));
    });

    it('says none, and renews nothing, when the store no longer holds the fish', async () => {
        const { settings } = watched();
        const cookie = cookieFor(crypto.randomUUID(), settings);
        const response = await me(request('/api/me', { changes: { cookie } }), settings);
        expect(await response.json()).toEqual({ status: 'none' });
        expect(response.headers.get('Set-Cookie')).toBeNull();
    });

    it('signs a cookie of the previous key again with the current one', async () => {
        const { settings, store } = watched();
        const fish = await store.inner.create(newFish());
        const oldCookie = cookieFor(fish.id, settings);
        const rotated = {
            ...settings,
            cookie: { ...settings.cookie, key: Buffer.alloc(32, 9), previousKey: settings.cookie.key }
        };
        const response = await me(request('/api/me', { changes: { cookie: oldCookie } }), rotated);
        expect(await response.json()).toEqual({ status: 'swimming', fish });
        expect(response.headers.get('Set-Cookie')).toBe(setCookie(fish.id, rotated.cookie));
        expect(response.headers.get('Set-Cookie')).not.toContain(oldCookie);
    });
});
