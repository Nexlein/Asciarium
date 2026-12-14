import { describe, expect, it } from 'vitest';
import { InstanceLimit } from '../instance-limit.ts';
import { SEARCH_MOST } from '../rules.ts';
import { searchFish } from './search.ts';
import { NOW, request, watched } from './fixtures.ts';
import { newFish } from '../../tests/fixtures.ts';

const search = searchFish();

describe('GET /api/search/{kind}/{name}', () => {
    it('finds the swimming fish with a link, the latest first, and the edge keeps it 15 seconds', async () => {
        const { settings, store } = watched();
        const nemo = await store.inner.setLinks(await store.inner.create(newFish('Nemo')), { github: 'Nexlein' });
        await store.inner.create(newFish('Bare'));
        const dory = await store.inner.setLinks(await store.inner.create(newFish('Dory')), { linkedin: 'nexlein' });
        const response = await search(request('/api/search/name/nexlein'), settings, NOW);
        expect(response.status).toBe(200);
        expect(response.headers.get('Cache-Control')).toBe('s-maxage=15, stale-while-revalidate=45');
        expect(response.headers.get('Set-Cookie')).toBeNull();
        expect(await response.json()).toEqual({ fish: [dory, nemo] });
        expect(store.calls).toEqual(['search']);
    });

    it('finds none, as a 200 kept as long: no fish has that link', async () => {
        const { settings } = watched();
        const response = await search(request('/api/search/github/nexlein'), settings, NOW);
        expect(response.status).toBe(200);
        expect(response.headers.get('Cache-Control')).toBe('s-maxage=15, stale-while-revalidate=45');
        expect(await response.json()).toEqual({ fish: [] });
    });

    it(`answers ${SEARCH_MOST} fish at most, the latest`, async () => {
        const { settings, store } = watched();
        const made = [];
        for (let i = 0; i < SEARCH_MOST + 2; i++)
            made.push(await store.inner.setLinks(await store.inner.create(newFish()), { github: 'nexlein' }));
        const response = await search(request('/api/search/github/nexlein'), settings, NOW);
        expect(await response.json()).toEqual({ fish: made.toReversed().slice(0, SEARCH_MOST) });
    });

    it.each(['/api/search/name/Nexlein', '/api/search/site/nexlein.dev', '/api/search/name/a/b', '/api/search/x'])(
        "answers 404 for %s, no search's address, without a store call or the edge keeping it",
        async (path) => {
            const { settings, store } = watched();
            const response = await search(request(path), settings, NOW);
            expect(response.status).toBe(404);
            expect(response.headers.get('Cache-Control')).toBe('no-store');
            expect(store.calls).toEqual([]);
        }
    );

    it('refuses a query string, which would get past the edge cache, without a store call', async () => {
        const { settings, store } = watched();
        const response = await search(request('/api/search/name/nexlein?x=1'), settings, NOW);
        expect(response.status).toBe(400);
        expect(store.calls).toEqual([]);
    });

    it('refuses a network past its searches of the day, until the day ends, without a store call', async () => {
        const { settings, store } = watched();
        const limited = searchFish(new InstanceLimit({ perAddressDay: 2, perBlockDay: 10, networksKept: 10 }));
        for (const name of ['nemo', 'dory']) await limited(request(`/api/search/name/${name}`), settings, NOW);
        const refused = await limited(request('/api/search/name/marlin'), settings, NOW);
        expect(refused.status).toBe(429);
        expect(refused.headers.get('Retry-After')).toBe('41400');
        expect(store.calls).toEqual(['search', 'search']);
        // An address no search has costs no search of the day
        const other = searchFish(new InstanceLimit({ perAddressDay: 1, perBlockDay: 10, networksKept: 10 }));
        await other(request('/api/search/name/Nemo'), settings, NOW);
        expect((await other(request('/api/search/name/nemo'), settings, NOW)).status).toBe(200);
    });
});
