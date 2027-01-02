import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiError, Created, FishList } from '../../shared/api.ts';
import { LIST_SIZE, MAKE_STORE_CALLS, TOKEN_MAX_AGE_MS, TOKEN_MIN_AGE_MS } from '../../shared/api.ts';
import { HUE_MAX } from '../../shared/fish.ts';
import type { Fish } from '../../shared/fish.ts';
import { issueToken } from '../form-token.ts';
import type { Settings } from '../settings.ts';
import { OWNERS_KEPT_MS, OWNERS_RETRY_MS } from '../rules.ts';
import { StoreUnavailable } from '../store/store.ts';
import { createFish, findFish, listFish } from './fish.ts';
import { cookieFor, FailedCreateStore, ISSUED, newFishBody, NOW, RemovedStore, request, watched } from './fixtures.ts';
import type { WatchedStore } from './fixtures.ts';
import { NEMO, newFish } from '../../tests/fixtures.ts';

const make = (settings: Settings, more: Parameters<typeof request>[1] = {}) =>
    createFish(request('/api/fish', { body: newFishBody(settings), ...more }), settings, NOW);
/** The cookie an answer gave, as the browser sends it back. */
const cookieOf = (response: Response) => response.headers.get('Set-Cookie')?.split(';')[0] ?? '';
/** One instance's list, asked for at a time: its fish. */
function lister(settings: Settings): (now: number) => Promise<Fish[]> {
    const list = listFish();
    return async (now) => {
        const response = await list(request('/api/fish'), settings, now);
        expect(response.status).toBe(200);
        return ((await response.json()) as FishList).fish;
    };
}
/** The same, their numbers alone. */
function numbersOf(settings: Settings): (now: number) => Promise<number[]> {
    const list = lister(settings);
    return async (now) => (await list(now)).map(({ number }) => number);
}
/** The owner's fish, then enough newer ones to fill the list without it. */
async function ownersAndFullList(store: WatchedStore): Promise<Fish> {
    const owners = await store.inner.create(newFish('Owner'));
    for (let made = 0; made < LIST_SIZE; made++) await store.inner.create(newFish());
    return owners;
}

describe('GET /api/fish', () => {
    it('lists the latest fish first, and the edge keeps the list 15 seconds', async () => {
        const { settings, store } = watched();
        const first = await store.inner.create(newFish('Nemo'));
        const second = await store.inner.create(newFish('Dory'));
        const response = await listFish()(request('/api/fish'), settings, NOW);
        expect(response.status).toBe(200);
        expect(response.headers.get('Cache-Control')).toBe(
            's-maxage=15, stale-while-revalidate=45, stale-if-error=86400'
        );
        expect(response.headers.get('Set-Cookie')).toBeNull();
        expect(await response.json()).toEqual({ fish: [second, first] });
    });

    it("lists the owner's fish, #0, after the latest once newer fish fill the list, asked of the store now and then", async () => {
        const { settings, store } = watched();
        const numbers = numbersOf(settings);
        const owners = await store.inner.create(newFish('Owner'));
        for (let made = 1; made < LIST_SIZE; made++) await store.inner.create(newFish());
        const latest = Array.from({ length: LIST_SIZE }, (_, at) => LIST_SIZE - 1 - at);
        expect(await numbers(NOW)).toEqual(latest);
        expect(store.calls).toEqual(['list']);
        await store.inner.create(newFish());
        const full = [LIST_SIZE, ...latest];
        expect(await numbers(NOW)).toEqual(full);
        expect(await numbers(NOW + OWNERS_KEPT_MS - 1)).toEqual(full);
        expect(store.calls).toEqual(['list', 'list', 'numbered', 'list']);
        // Hidden by the owner himself: gone from the list once it is asked again
        await store.inner.hide(owners.id);
        expect(await numbers(NOW + OWNERS_KEPT_MS)).toEqual(full.slice(0, -1));
        expect(await numbers(NOW + 2 * OWNERS_KEPT_MS - 1)).toEqual(full.slice(0, -1));
        expect(store.calls.filter((call) => call === 'numbered')).toHaveLength(2);
    });

    it("goes out without the owner's fish when the store fails to give it, asked again a minute later", async () => {
        const { settings, store } = watched();
        await ownersAndFullList(store);
        const asked = vi.spyOn(store, 'numbered').mockRejectedValueOnce(new StoreUnavailable('Upstash did not answer'));
        const numbers = numbersOf(settings);
        const latest = Array.from({ length: LIST_SIZE }, (_, at) => LIST_SIZE - at);
        expect(await numbers(NOW)).toEqual(latest);
        expect(await numbers(NOW + OWNERS_RETRY_MS - 1)).toEqual(latest);
        expect(asked).toHaveBeenCalledTimes(1);
        expect(await numbers(NOW + OWNERS_RETRY_MS)).toEqual([...latest, 0]);
        expect(asked).toHaveBeenCalledTimes(2);
    });

    it("keeps the owner's fish as last read while the store fails to give it, asked once a minute", async () => {
        const { settings, store } = watched();
        await ownersAndFullList(store);
        const numbers = numbersOf(settings);
        const full = await numbers(NOW);
        expect(full.at(-1)).toBe(0);
        const asked = vi.spyOn(store, 'numbered').mockRejectedValue(new StoreUnavailable('Upstash did not answer'));
        const failed = NOW + OWNERS_KEPT_MS;
        expect(await numbers(failed)).toEqual(full);
        expect(await numbers(failed + OWNERS_RETRY_MS - 1)).toEqual(full);
        expect(asked).toHaveBeenCalledTimes(1);
        expect(await numbers(failed + OWNERS_RETRY_MS)).toEqual(full);
        expect(asked).toHaveBeenCalledTimes(2);
    });

    it("leaves any other error met on the owner's fish to the router: only a store that fails is waited out", async () => {
        const { settings, store } = watched();
        await ownersAndFullList(store);
        vi.spyOn(store, 'numbered').mockRejectedValue(new TypeError('not a fish'));
        await expect(listFish()(request('/api/fish'), settings, NOW)).rejects.toThrow('not a fish');
    });

    it('lists a fish once when the owner has just swapped #0 for a newer number', async () => {
        const { settings, store } = watched();
        const owners = await ownersAndFullList(store);
        const list = lister(settings);
        const [newest] = await list(NOW);
        if (!newest) throw new Error('expected a full list');
        await store.inner.swap(owners.id, newest.id);
        const swapped = await list(NOW + 1);
        expect(swapped.filter(({ id }) => id === owners.id).map(({ number }) => number)).toEqual([LIST_SIZE]);
        expect(swapped).toHaveLength(LIST_SIZE);
        // The new #0 comes in once it is asked for
        expect((await list(NOW + OWNERS_KEPT_MS)).at(-1)).toMatchObject({ id: newest.id, number: 0 });
    });

    it('refuses a query string, which would get past the edge cache, without a store call', async () => {
        const { settings, store } = watched();
        const response = await listFish()(request('/api/fish?page=2'), settings, NOW);
        expect(response.status).toBe(400);
        expect(store.calls).toEqual([]);
    });
});

describe('GET /api/fish/{number}', () => {
    it('finds a swimming fish by its number, and the edge keeps it as the list', async () => {
        const { settings, store } = watched();
        await store.inner.create(newFish('Nemo'));
        const dory = await store.inner.create(newFish('Dory'));
        const response = await findFish(request('/api/fish/1'), settings);
        expect(response.status).toBe(200);
        expect(response.headers.get('Cache-Control')).toBe(
            's-maxage=15, stale-while-revalidate=45, stale-if-error=86400'
        );
        expect(response.headers.get('Set-Cookie')).toBeNull();
        expect(await response.json()).toEqual({ fish: dory });
        expect(store.calls).toEqual(['numbered']);
    });

    it('finds none hidden, removed or never made, alike; the edge keeps that 15 seconds, past no failure', async () => {
        const { settings, store } = watched();
        const hidden = await store.inner.create(newFish('Nemo'));
        const removed = await store.inner.create(newFish('Dory'));
        await store.inner.hide(hidden.id);
        await store.inner.remove(removed.id);
        for (const path of ['/api/fish/0', '/api/fish/1', '/api/fish/7']) {
            const response = await findFish(request(path), settings);
            expect(response.status).toBe(404);
            expect(response.headers.get('Cache-Control')).toBe('s-maxage=15, stale-while-revalidate=45');
            expect(await response.json()).toEqual({ error: 'not-found' });
        }
    });

    it.each(['/api/fish/01', '/api/fish/-1', '/api/fish/1.5', '/api/fish/1e3', '/api/fish/12345678901', '/api/fish/a'])(
        'answers 404 for %s, no number as an address writes it, without a store call or the edge keeping it',
        async (path) => {
            const { settings, store } = watched();
            const response = await findFish(request(path), settings);
            expect(response.status).toBe(404);
            expect(response.headers.get('Cache-Control')).toBe('no-store');
            expect(store.calls).toEqual([]);
        }
    );

    it('refuses a query string, which would get past the edge cache, without a store call', async () => {
        const { settings, store } = watched();
        const response = await findFish(request('/api/fish/0?x=1'), settings);
        expect(response.status).toBe(400);
        expect(store.calls).toEqual([]);
    });
});

describe('POST /api/fish', () => {
    it('makes a fish, numbered from #0, and gives this browser its cookie', async () => {
        const { settings } = watched();
        const response = await make(settings, { body: newFishBody(settings, { name: '  Zoé  ' }) });
        expect(response.status).toBe(201);
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        const { fish } = (await response.json()) as Created;
        expect(fish).toEqual({
            id: expect.stringMatching(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/),
            number: 0,
            name: 'Zoé',
            ...NEMO,
            createdAt: '2026-12-05T12:30:00.000Z'
        });
        expect(response.headers.get('Set-Cookie')).toMatch(
            new RegExp(
                `^__Host-fish=v1\\.${fish.id}\\.[\\w-]{43}; Max-Age=34560000; Path=/; HttpOnly; SameSite=Strict; Secure$`
            )
        );
        expect(await (await listFish()(request('/api/fish'), settings, NOW)).json()).toEqual({ fish: [fish] });
    });

    it('keeps nothing from the body but the name and the parts', async () => {
        const { settings } = watched();
        const body = newFishBody(settings, { number: 99, id: 'mine', createdAt: 'now', extra: true });
        const { fish } = (await (await make(settings, { body })).json()) as Created;
        expect(fish.number).toBe(0);
        expect(Object.keys(fish).toSorted()).toEqual(
            ['body', 'colours', 'createdAt', 'eye', 'id', 'name', 'number', 'size', 'tail'].toSorted()
        );
        expect(fish.createdAt).toBe('2026-12-05T12:30:00.000Z');
    });

    it('makes a fish with its links as kept, the empty ones left out; an account may hold what a name may not', async () => {
        const { settings } = watched();
        const links = { linkedin: 'linkedin.com/in/Nielsen-CB', github: '', site: 'https://staff.example.edu/' };
        const response = await make(settings, { body: newFishBody(settings, { links }) });
        expect(response.status).toBe(201);
        const { fish } = (await response.json()) as Created;
        expect(fish.links).toEqual({ linkedin: 'nielsen-cb', site: 'https://staff.example.edu' });
        expect(await (await listFish()(request('/api/fish'), settings, NOW)).json()).toEqual({ fish: [fish] });
    });

    const refusals: [string, (settings: Settings) => Parameters<typeof request>[1], number, ApiError][] = [
        [
            'a body over 2 KB',
            (s) => ({ body: newFishBody(s, { name: 'x'.repeat(3000) }) }),
            400,
            { error: 'bad-request' }
        ],
        ['no Origin', (s) => ({ body: newFishBody(s), changes: { origin: null } }), 403, { error: 'bad-origin' }],
        [
            'another Origin',
            (s) => ({ body: newFishBody(s), changes: { origin: 'https://asciarium.vercel.app' } }),
            403,
            { error: 'bad-origin' }
        ],
        [
            'a body not declared as JSON',
            (s) => ({ body: newFishBody(s), changes: { 'content-type': 'text/plain' } }),
            400,
            { error: 'bad-request' }
        ],
        ['a body that is not JSON', () => ({ body: 'Nemo' }), 400, { error: 'bad-request' }],
        ['a list', () => ({ body: [] }), 400, { error: 'bad-request' }],
        ['the honeypot filled', (s) => ({ body: newFishBody(s, { website: 'x' }) }), 400, { error: 'bad-request' }],
        [
            'the honeypot missing',
            (s) => ({ body: newFishBody(s, { website: undefined }) }),
            400,
            { error: 'bad-request' }
        ],
        ['no token', (s) => ({ body: newFishBody(s, { token: undefined }) }), 403, { error: 'bad-token' }],
        [
            'a token too fresh',
            (s) => ({ body: newFishBody(s, { token: issueToken(s.formKey, NOW - TOKEN_MIN_AGE_MS + 1) }) }),
            403,
            { error: 'bad-token' }
        ],
        [
            'a token too old',
            (s) => ({ body: newFishBody(s, { token: issueToken(s.formKey, NOW - TOKEN_MAX_AGE_MS - 1) }) }),
            403,
            { error: 'bad-token' }
        ],
        [
            'a token of another key',
            (s) => ({ body: newFishBody(s, { token: issueToken(Buffer.alloc(32, 1), ISSUED) }) }),
            403,
            { error: 'bad-token' }
        ],
        ['a name that is not text', (s) => ({ body: newFishBody(s, { name: 42 }) }), 400, { error: 'bad-request' }],
        [
            'an empty name',
            (s) => ({ body: newFishBody(s, { name: '  ' }) }),
            400,
            { error: 'bad-name', reason: 'empty' }
        ],
        [
            'a name with a character it cannot hold',
            (s) => ({ body: newFishBody(s, { name: 'Nemo<3' }) }),
            400,
            { error: 'bad-name', reason: 'bad-character' }
        ],
        [
            'a word of the list',
            (s) => ({ body: newFishBody(s, { name: 'B4stard' }) }),
            400,
            { error: 'bad-name', reason: 'refused' }
        ],
        [
            'a reserved name',
            (s) => ({ body: newFishBody(s, { name: 'Nexlein' }) }),
            400,
            { error: 'bad-name', reason: 'refused' }
        ],
        ['an unknown part', (s) => ({ body: newFishBody(s, { tail: '<>' }) }), 400, { error: 'bad-request' }],
        [
            'links that are not an object',
            (s) => ({ body: newFishBody(s, { links: 'x' }) }),
            400,
            { error: 'bad-request' }
        ],
        [
            'a kind of link it does not know',
            (s) => ({ body: newFishBody(s, { links: { twitter: 'x' } }) }),
            400,
            { error: 'bad-request' }
        ],
        [
            'a site without https',
            (s) => ({ body: newFishBody(s, { links: { site: 'http://nexlein.dev' } }) }),
            400,
            { error: 'bad-link', kind: 'site', reason: 'not-https' }
        ],
        [
            'a link shortener',
            (s) => ({ body: newFishBody(s, { links: { site: 'https://bit.ly/abc' } }) }),
            400,
            { error: 'bad-link', kind: 'site', reason: 'refused' }
        ],
        [
            'a link of the owner’s own, which only his fish may hold',
            (s) => ({ body: newFishBody(s, { links: { github: 'Nexlein' } }) }),
            400,
            { error: 'bad-link', kind: 'github', reason: 'refused' }
        ],
        [
            'a listed word in a link',
            (s) => ({ body: newFishBody(s, { links: { github: 'b4stard' } }) }),
            400,
            { error: 'bad-link', kind: 'github', reason: 'refused' }
        ],
        [
            'a colour out of range',
            (s) => ({ body: newFishBody(s, { colours: { tail: HUE_MAX + 1, body: 0, eye: 'ink' } }) }),
            400,
            { error: 'bad-request' }
        ]
    ];

    it.each(refusals)('refuses %s, without a store call', async (_label, init, status, error) => {
        const { settings, store } = watched();
        const response = await make(settings, init(settings));
        expect(response.status).toBe(status);
        expect(await response.json()).toEqual(error);
        expect(store.calls).toEqual([]);
    });

    const twoFailures: [string, (settings: Settings) => Parameters<typeof request>[1], ApiError][] = [
        [
            'a body over 2 KB, then no Origin',
            (s) => ({ body: newFishBody(s, { name: 'x'.repeat(3000) }), changes: { origin: null } }),
            { error: 'bad-request' }
        ],
        [
            'another Origin, then a body not declared as JSON',
            (s) => ({ body: newFishBody(s), changes: { origin: 'https://example.com', 'content-type': 'text/plain' } }),
            { error: 'bad-origin' }
        ],
        [
            'the honeypot filled, then no token',
            (s) => ({ body: newFishBody(s, { website: 'x', token: undefined }) }),
            { error: 'bad-request' }
        ],
        [
            'no token, then a refused name',
            (s) => ({ body: newFishBody(s, { token: undefined, name: 'B4stard' }) }),
            { error: 'bad-token' }
        ],
        [
            'a refused name, then an unknown part',
            (s) => ({ body: newFishBody(s, { name: 'B4stard', tail: '<>' }) }),
            { error: 'bad-name', reason: 'refused' }
        ]
    ];

    it.each(twoFailures)('answers the first guard of %s', async (_label, init, error) => {
        const { settings, store } = watched();
        expect(await (await make(settings, init(settings))).json()).toEqual(error);
        expect(store.calls).toEqual([]);
    });

    it('gives a browser that has a fish that fish, swimming, and spends no number', async () => {
        const { settings, store } = watched();
        const mine = await store.inner.create(newFish('Nemo'));
        const response = await make(settings, { changes: { cookie: cookieFor(mine.id, settings) } });
        expect(response.status).toBe(409);
        expect(await response.json()).toEqual({ error: 'has-fish', fish: mine, status: 'swimming' });
        expect(store.calls).toEqual(['find']);
        expect((await store.inner.create(newFish('Dory'))).number).toBe(1);
    });

    it('gives a browser whose fish is hidden that fish too, and says it is hidden', async () => {
        const { settings, store } = watched();
        const mine = await store.inner.create(newFish('Nemo'));
        await store.inner.hide(mine.id);
        const response = await make(settings, { changes: { cookie: cookieFor(mine.id, settings) } });
        expect(response.status).toBe(409);
        expect(await response.json()).toEqual({ error: 'has-fish', fish: mine, status: 'hidden' });
        expect(store.calls).toEqual(['find']);
    });

    it('makes no fish for a browser whose fish the owner removed', async () => {
        const { settings, store } = watched(new RemovedStore());
        const response = await make(settings, { changes: { cookie: cookieFor(crypto.randomUUID(), settings) } });
        expect(response.status).toBe(409);
        expect(await response.json()).toEqual({ error: 'fish-removed' });
        expect(store.calls).toEqual(['find']);
    });

    it('treats a forged cookie as none, without reading it from the store', async () => {
        const { settings, store } = watched();
        const forged = `__Host-fish=v1.${crypto.randomUUID()}.${'A'.repeat(43)}`;
        const response = await make(settings, { changes: { cookie: forged } });
        expect(response.status).toBe(201);
        expect(store.calls).toEqual(['spendNonce', 'take', 'create']);
    });

    it('makes a new fish for a cookie whose fish the store no longer holds, the most store calls in a row', async () => {
        const { settings, store } = watched();
        const lost = crypto.randomUUID();
        const response = await make(settings, { changes: { cookie: cookieFor(lost, settings) } });
        expect(response.status).toBe(201);
        expect(response.headers.get('Set-Cookie')).not.toContain(lost);
        // The page waits for this many (src/tank/client/client.ts): one more, and it could give up on a fish made
        expect(store.calls).toEqual(['find', 'spendNonce', 'take', 'create']);
        expect(store.calls).toHaveLength(MAKE_STORE_CALLS);
    });

    describe('when the store throws on the new fish', () => {
        afterEach(() => {
            vi.restoreAllMocks();
        });

        it('answers 503 with the cookie of the fish it made: the same request again gets that fish', async () => {
            const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
            const { settings, store } = watched(new FailedCreateStore(true));
            const lost = await make(settings);
            expect(lost.status).toBe(503);
            expect(await lost.json()).toEqual({ error: 'unavailable' });
            expect(log).toHaveBeenCalledWith(expect.any(StoreUnavailable));
            const [fish] = await store.inner.list(LIST_SIZE);
            expect(fish).toBeDefined();
            expect(cookieOf(lost)).toBe(cookieFor(fish?.id ?? '', settings));
            const again = await make(settings, { changes: { cookie: cookieOf(lost) } });
            expect(again.status).toBe(409);
            expect(await again.json()).toEqual({ error: 'has-fish', fish, status: 'swimming' });
            expect(await store.inner.list(LIST_SIZE)).toEqual([fish]);
        });

        it('answers 503 with a cookie that names no fish when it made none: the same request again makes one', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            const { settings, store } = watched(new FailedCreateStore(false));
            const lost = await make(settings);
            expect(lost.status).toBe(503);
            expect(await lost.json()).toEqual({ error: 'unavailable' });
            expect(cookieOf(lost)).toMatch(/^__Host-fish=v1\./);
            expect(await store.inner.list(LIST_SIZE)).toEqual([]);
            const again = await make(settings, { changes: { cookie: cookieOf(lost) } });
            expect(again.status).toBe(201);
            const { fish } = (await again.json()) as Created;
            expect(await store.inner.list(LIST_SIZE)).toEqual([fish]);
            expect(cookieOf(again)).toBe(cookieFor(fish.id, settings));
        });

        it('leaves any other error to the router, without a cookie', async () => {
            const { settings } = watched(new FailedCreateStore(false, new Error('Redis: ERR')));
            await expect(make(settings)).rejects.toThrow('Redis: ERR');
        });
    });

    it('takes a form token once, its nonce kept as long as a token is valid, and counts nothing for a replayed one', async () => {
        const { settings, store } = watched();
        const body = newFishBody(settings);
        expect((await make(settings, { body })).status).toBe(201);
        expect(store.nonceTtls).toEqual([TOKEN_MAX_AGE_MS / 1000]);
        store.calls.splice(0);
        const again = await make(settings, { body });
        expect(again.status).toBe(403);
        expect(await again.json()).toEqual({ error: 'bad-token' });
        expect(store.calls).toEqual(['spendNonce']);
    });

    it('takes 10 fish an hour from one address, then says when to come back', async () => {
        const { settings } = watched();
        for (let made = 0; made < 10; made += 1) {
            expect((await make(settings)).status).toBe(201);
        }
        const refused = await make(settings);
        expect(refused.status).toBe(429);
        expect(refused.headers.get('Retry-After')).toBe('1800');
        expect(await refused.json()).toEqual({ error: 'too-many' });
        const elsewhere = await make(settings, { changes: { 'x-vercel-forwarded-for': '198.51.100.7' } });
        expect(elsewhere.status).toBe(201);
    });
});
