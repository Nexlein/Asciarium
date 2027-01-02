import { describe, expect, it, vi } from 'vitest';
import { setCookie } from '../cookie.ts';
import { cookieFor, NOW, RemovedStore, request, watched } from './fixtures.ts';
import type { Settings } from '../settings.ts';
import { LIMITS } from '../rules.ts';
import { changeLinks, me } from './me.ts';
import { newFish } from '../../tests/fixtures.ts';
import { LINKS_STORE_CALLS } from '../../shared/api.ts';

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
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ status: 'swimming', fish });
        expect(response.headers.get('Set-Cookie')).toBe(setCookie(fish.id, settings.cookie));
        expect(response.headers.get('Cache-Control')).toBe('private, no-store');
        expect(store.calls).toEqual(['find']);
    });

    it('shows a hidden fish to its maker', async () => {
        const { settings, store } = watched();
        const fish = await store.inner.create(newFish());
        await store.inner.hide(fish.id);
        const response = await me(request('/api/me', { changes: { cookie: cookieFor(fish.id, settings) } }), settings);
        expect(await response.json()).toEqual({ status: 'hidden', fish });
    });

    it('says removed, and keeps the cookie, when the owner removed the fish', async () => {
        const { settings } = watched(new RemovedStore());
        const id = crypto.randomUUID();
        const response = await me(request('/api/me', { changes: { cookie: cookieFor(id, settings) } }), settings);
        expect(response.status).toBe(200);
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

describe('PATCH /api/me', () => {
    const LINKS = { linkedin: 'in/ada-lovelace', github: '@ada', site: 'ada.dev' };
    const KEPT = { linkedin: 'ada-lovelace', github: 'ada', site: 'https://ada.dev' };
    const change = (settings: Settings, id: string | undefined, body: unknown = { links: LINKS }, from?: string) =>
        changeLinks(
            request('/api/me', {
                method: 'PATCH',
                body,
                changes: {
                    ...(id === undefined ? {} : { cookie: cookieFor(id, settings) }),
                    ...(from === undefined ? {} : { 'x-vercel-forwarded-for': from })
                }
            }),
            settings,
            NOW
        );

    it('gives the visitor’s swimming fish the links sent, in the tank too, and answers it as GET does', async () => {
        const { settings, store } = watched();
        const fish = await store.inner.create(newFish());
        const response = await change(settings, fish.id);
        expect(response.status).toBe(200);
        expect(response.headers.get('Cache-Control')).toBe('private, no-store');
        const changed = { ...fish, links: KEPT };
        expect(await response.json()).toEqual({ status: 'swimming', fish: changed });
        expect(await store.inner.list(1)).toEqual([changed]);
        // The page waits for this many (src/tank/client/client.ts): one more, and it could give up on a change still
        // made
        expect(store.calls).toEqual(['find', 'take', 'setLinks']);
        expect(store.calls).toHaveLength(LINKS_STORE_CALLS);
    });

    it('takes the owner’s own links on his fish, #0, and refuses them on any other, before the day’s count', async () => {
        const { settings, store } = watched();
        const links = { github: '@Nexlein', site: 'nexlein.dev' };
        const owners = await store.inner.create(newFish());
        const taken = await change(settings, owners.id, { links });
        expect(await taken.json()).toMatchObject({
            fish: { links: { github: 'Nexlein', site: 'https://nexlein.dev' } }
        });
        store.calls.length = 0;
        const other = await store.inner.create(newFish());
        const response = await change(settings, other.id, { links });
        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({ error: 'bad-link', kind: 'github', reason: 'refused' });
        expect(store.calls).toEqual(['find']);
    });

    it('takes every link off with empty texts, and changes nothing but the links', async () => {
        const { settings, store } = watched();
        const fish = await store.inner.create({ ...newFish(), links: KEPT });
        const body = { links: { linkedin: '', github: ' ', site: '' }, name: 'Other', tail: '<>' };
        const response = await change(settings, fish.id, body);
        const { links: _, ...bare } = fish;
        expect(await response.json()).toEqual({ status: 'swimming', fish: bare });
    });

    it.each([
        ['no links field', {}, { error: 'bad-request' }],
        ['a kind it does not know', { links: { twitter: 'x' } }, { error: 'bad-request' }],
        [
            'a link refused',
            { links: { github: 'nex_lein' } },
            { error: 'bad-link', kind: 'github', reason: 'not-a-link' }
        ],
        [
            'a listed word',
            { links: { site: 'https://b4stard.dev' } },
            { error: 'bad-link', kind: 'site', reason: 'refused' }
        ]
    ])('refuses %s, without a store call', async (_label, body, error) => {
        const { settings, store } = watched();
        const response = await change(settings, crypto.randomUUID(), body);
        expect(response.status).toBe(400);
        expect(await response.json()).toEqual(error);
        expect(store.calls).toEqual([]);
    });

    it('refuses another Origin, without a store call', async () => {
        const { settings, store } = watched();
        const fish = await store.inner.create(newFish());
        const response = await changeLinks(
            request('/api/me', {
                method: 'PATCH',
                body: { links: LINKS },
                changes: { cookie: cookieFor(fish.id, settings), origin: 'https://example.com' }
            }),
            settings,
            NOW
        );
        expect(response.status).toBe(403);
        expect(store.calls).toEqual([]);
    });

    it('takes no change without a cookie, without a store call', async () => {
        const { settings, store } = watched();
        const response = await change(settings, undefined);
        expect(response.status).toBe(403);
        expect(await response.json()).toEqual({ error: 'no-fish' });
        expect(store.calls).toEqual([]);
    });

    it('takes no change for a fish hidden, removed or no longer held', async () => {
        const { settings, store } = watched();
        const hidden = await store.inner.create(newFish('Hidden'));
        await store.inner.hide(hidden.id);
        expect(await (await change(settings, hidden.id)).json()).toEqual({ error: 'no-fish' });
        expect(await (await change(settings, crypto.randomUUID())).json()).toEqual({ error: 'no-fish' });
        const removed = watched(new RemovedStore());
        expect(await (await change(removed.settings, crypto.randomUUID())).json()).toEqual({ error: 'no-fish' });
        expect(await store.inner.find(hidden.id)).toEqual({ status: 'hidden', fish: hidden });
    });

    it.each([
        ['gone', 403, 'no-fish'],
        ['locked', 403, 'links-locked'],
        ['changed', 503, 'unavailable']
    ] as const)('says so when the store finds the fish %s since it was read', async (outcome, status, error) => {
        const { settings, store } = watched();
        const fish = await store.inner.create(newFish());
        vi.spyOn(store, 'setLinks').mockResolvedValue(outcome);
        const response = await change(settings, fish.id);
        expect([response.status, await response.json()]).toEqual([status, { error }]);
    });

    it('takes no change once the owner took the links off', async () => {
        const { settings, store } = watched();
        const fish = await store.inner.create(newFish());
        await store.inner.unlink(fish.id);
        const response = await change(settings, fish.id);
        expect(response.status).toBe(403);
        expect(await response.json()).toEqual({ error: 'links-locked' });
        // Refused before the day's count
        expect(store.calls).toEqual(['find']);
        expect(await store.inner.find(fish.id)).toEqual({ status: 'swimming', fish, unlinked: true });
    });

    it(`takes ${LIMITS.linksPerFish} changes a fish a day, then says when to come back`, async () => {
        const { settings, store } = watched();
        const fish = await store.inner.create(newFish());
        for (let at = 0; at < LIMITS.linksPerFish; at++) {
            // oxlint-disable-next-line no-await-in-loop -- one change after another, as a visitor makes them
            expect((await change(settings, fish.id)).status).toBe(200);
        }
        const refused = await change(settings, fish.id);
        expect(refused.status).toBe(429);
        expect(refused.headers.get('Retry-After')).toBe('41400');
        expect(await refused.json()).toEqual({ error: 'too-many' });
    });

    it(`takes ${LIMITS.linksPerAddress} changes a day from one address, whatever the fish`, async () => {
        const { settings, store } = watched();
        for (let at = 0; at < LIMITS.linksPerAddress; at++) {
            // oxlint-disable-next-line no-await-in-loop -- one change after another, from one address
            const fish = await store.inner.create(newFish(`Fish ${'a'.repeat(at % 10)}`));
            // oxlint-disable-next-line no-await-in-loop -- as above
            expect((await change(settings, fish.id)).status).toBe(200);
        }
        const last = await store.inner.create(newFish('Last'));
        expect((await change(settings, last.id)).status).toBe(429);
    });

    it(`takes ${LIMITS.linksPerBlock} changes a day from one block, whatever the address`, async () => {
        const { settings, store } = watched();
        // Each address of the block up to its own limit, the next one past the block's
        const addresses = LIMITS.linksPerBlock / LIMITS.linksPerAddress;
        for (let at = 0; at < LIMITS.linksPerBlock; at++) {
            const from = `203.0.113.${1 + Math.floor(at / LIMITS.linksPerAddress)}`;
            // oxlint-disable-next-line no-await-in-loop -- one change after another, from one block
            const fish = await store.inner.create(newFish(`Fish ${'a'.repeat(at % 10)}`));
            // oxlint-disable-next-line no-await-in-loop -- as above
            expect((await change(settings, fish.id, undefined, from)).status).toBe(200);
        }
        const last = await store.inner.create(newFish('Last'));
        expect((await change(settings, last.id, undefined, `203.0.113.${1 + addresses}`)).status).toBe(429);
        expect((await change(settings, last.id, undefined, '198.51.100.1')).status).toBe(200);
    });
});
