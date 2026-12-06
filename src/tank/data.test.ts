import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadFish, loadMe, sendReport } from './data.ts';
import { NEMO } from '../../tests/fixtures.ts';

/** Fish number `n`, as the API sends it. */
const fish = (n: number) => ({
    ...NEMO,
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    number: n,
    name: `Fish ${n}`,
    createdAt: '2026-12-06T09:30:00.000Z'
});

/** A server that answers each path with this status and body (none: no body); a body of `Error` makes the request
 * fail. The requests it took, with their options. */
function serve(answers: Record<string, [number, unknown]>): { path: string; init?: RequestInit }[] {
    const asked: { path: string; init?: RequestInit }[] = [];
    vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
        asked.push({ path, init });
        const [status, body] = answers[path] ?? [404, { error: 'not-found' }];
        if (body instanceof Error) throw body;
        return new Response(body === undefined ? null : JSON.stringify(body), { status });
    });
    return asked;
}

/** A server that never answers, and the page's time limit, run out at once by `late()`. */
function hang(): { late: () => void } {
    const limit = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(limit.signal);
    vi.stubGlobal(
        'fetch',
        (_path: string, init?: RequestInit) =>
            new Promise((_done, fail) => init?.signal?.addEventListener('abort', () => fail(init.signal?.reason)))
    );
    return { late: () => limit.abort(new DOMException('The operation timed out.', 'TimeoutError')) };
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('loading the fish', () => {
    it("brings the latest fish and the visitor's own, each asked with a time limit", async () => {
        const asked = serve({
            '/api/fish': [200, { fish: [fish(2), fish(1)] }],
            '/api/me': [200, { status: 'swimming', fish: fish(1) }]
        });
        expect(await loadFish()).toEqual({
            pool: [fish(2), fish(1)],
            own: { fish: fish(1), hidden: false },
            status: 'swimming'
        });
        expect(asked.map(({ path }) => path).toSorted()).toEqual(['/api/fish', '/api/me']);
        expect(asked.every(({ init }) => init?.signal instanceof AbortSignal)).toBe(true);
    });

    it.each([
        [
            'shows a hidden fish to its maker, marked',
            { status: 'hidden', fish: fish(1) },
            { fish: fish(1), hidden: true }
        ],
        ['shows no fish of a visitor who has none', { status: 'none' }, undefined],
        ['shows no fish of a visitor whose fish was removed', { status: 'removed' }, undefined]
    ])('%s', async (_label, me, own) => {
        serve({ '/api/fish': [200, { fish: [fish(2)] }], '/api/me': [200, me] });
        expect(await loadFish()).toEqual({ pool: [fish(2)], own, status: me.status });
    });

    it("swims without the visitor's fish when /api/me fails, as if there were none", async () => {
        serve({ '/api/fish': [200, { fish: [fish(2)] }], '/api/me': [503, { error: 'unavailable' }] });
        expect(await loadFish()).toEqual({ pool: [fish(2)], own: undefined, status: 'none' });
        serve({ '/api/fish': [200, { fish: [fish(2)] }], '/api/me': [200, new Error('offline')] });
        expect((await loadFish()).status).toBe('none');
        serve({ '/api/fish': [200, { fish: [fish(2)] }], '/api/me': [200, { status: 'swimming' }] });
        expect((await loadFish()).status).toBe('none');
    });

    it('leaves out a fish whose shape is off', async () => {
        serve({ '/api/fish': [200, { fish: [fish(3), { ...fish(2), tail: '<script>' }, 'fish', fish(1)] }] });
        expect((await loadFish()).pool).toEqual([fish(3), fish(1)]);
    });

    it('rejects when the list cannot be had', async () => {
        serve({ '/api/fish': [503, { error: 'unavailable' }] });
        await expect(loadFish()).rejects.toThrow('/api/fish: 503');
        serve({ '/api/fish': [200, { list: [] }] });
        await expect(loadFish()).rejects.toThrow('not a list');
        serve({ '/api/fish': [200, new Error('offline')] });
        await expect(loadFish()).rejects.toThrow('offline');
    });

    it('rejects when the list does not come in time', async () => {
        const { late } = hang();
        const loading = loadFish();
        late();
        await expect(loading).rejects.toThrow('timed out');
    });
});

describe("the visitor's own fish, asked again", () => {
    it('is where it stands now, or none when the answer cannot be had', async () => {
        serve({ '/api/me': [200, { status: 'hidden', fish: fish(1) }] });
        expect(await loadMe()).toEqual({ status: 'hidden', fish: fish(1) });
        serve({ '/api/me': [503, { error: 'unavailable' }] });
        expect(await loadMe()).toEqual({ status: 'none' });
    });
});

describe('reporting a fish', () => {
    it("sends the fish's id as JSON, with a time limit, and says it is taken", async () => {
        const asked = serve({ '/api/report': [204, undefined] });
        expect(await sendReport(fish(2).id)).toBe('reported');
        expect(asked).toHaveLength(1);
        const { init } = asked[0] ?? {};
        expect(init?.method).toBe('POST');
        expect(new Headers(init?.headers).get('content-type')).toBe('application/json');
        expect(init?.body).toBe(JSON.stringify({ id: fish(2).id }));
        expect(init?.signal).toBeInstanceOf(AbortSignal);
    });

    it.each([
        [429, { error: 'too-many' }, 'too-many'],
        [404, { error: 'not-found' }, 'gone'],
        [403, { error: 'no-fish' }, 'no-fish'],
        [403, { error: 'bad-origin' }, 'failed'],
        [400, { error: 'bad-request' }, 'failed'],
        [500, { error: 'server-error' }, 'failed'],
        [503, { error: 'unavailable' }, 'failed'],
        [200, {}, 'failed']
    ])('answered %i %o, says %s', async (status, body, outcome) => {
        serve({ '/api/report': [status, body] });
        expect(await sendReport(fish(2).id)).toBe(outcome);
    });

    it('says it failed when no answer comes, or one that is not JSON', async () => {
        serve({ '/api/report': [204, new Error('offline')] });
        expect(await sendReport(fish(2).id)).toBe('failed');
        vi.stubGlobal('fetch', async () => new Response('<html>', { status: 403 }));
        expect(await sendReport(fish(2).id)).toBe('failed');
    });

    it('says it failed when the answer does not come in time', async () => {
        const { late } = hang();
        const reporting = sendReport(fish(2).id);
        late();
        expect(await reporting).toBe('failed');
    });
});
