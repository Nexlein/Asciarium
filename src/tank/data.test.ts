import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadFish } from './data.ts';
import { NEMO } from '../../tests/fixtures.ts';

/** Fish number `n`, as the API sends it. */
const fish = (n: number) => ({
    ...NEMO,
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    number: n,
    name: `Fish ${n}`,
    createdAt: '2026-12-06T09:30:00.000Z'
});

/** A server that answers each path with this status and body; a body of `Error` makes the request fail. */
function serve(answers: Record<string, [number, unknown]>): void {
    vi.stubGlobal('fetch', async (path: string) => {
        const [status, body] = answers[path] ?? [404, { error: 'not-found' }];
        if (body instanceof Error) throw body;
        return new Response(JSON.stringify(body), { status });
    });
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('loading the fish', () => {
    it("brings the latest fish and the visitor's own", async () => {
        serve({
            '/api/fish': [200, { fish: [fish(2), fish(1)] }],
            '/api/me': [200, { status: 'swimming', fish: fish(1) }]
        });
        expect(await loadFish()).toEqual({ pool: [fish(2), fish(1)], own: fish(1) });
    });

    it.each([
        ['shows a hidden fish to its maker', { status: 'hidden', fish: fish(1) }, fish(1)],
        ['shows no fish of a visitor who has none', { status: 'none' }, undefined],
        ['shows no fish of a visitor whose fish was removed', { status: 'removed' }, undefined]
    ])('%s', async (_label, me, own) => {
        serve({ '/api/fish': [200, { fish: [fish(2)] }], '/api/me': [200, me] });
        expect((await loadFish()).own).toEqual(own);
    });

    it("swims without the visitor's fish when /api/me fails", async () => {
        serve({ '/api/fish': [200, { fish: [fish(2)] }], '/api/me': [503, { error: 'unavailable' }] });
        expect(await loadFish()).toEqual({ pool: [fish(2)], own: undefined });
        serve({ '/api/fish': [200, { fish: [fish(2)] }], '/api/me': [200, new Error('offline')] });
        expect((await loadFish()).own).toBeUndefined();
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
});
