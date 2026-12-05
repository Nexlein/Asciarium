import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ROUTES } from '../server/router.ts';

const doc = readFileSync(new URL('../docs/api.md', import.meta.url), 'utf8');
/** The methods of each route in the table of docs/api.md: `/api/fish` → GET, POST. */
const documented = new Map<string, string[]>();
for (const [, method = '', path = ''] of doc.matchAll(/^\| `(GET|POST) (\/api\/[\w-]+)`/gm)) {
    documented.set(path, [...(documented.get(path) ?? []), method]);
}

/** Routes and their methods, the methods in order, to compare two tables. */
function methodsOf(routes: Iterable<[string, string[]]>): Record<string, string[]> {
    return Object.fromEntries([...routes].map(([path, names]) => [path, names.toSorted()]));
}

type Handler = (request: Request) => Promise<Response>;
const fn = (await import('../api/[route].ts')) as Record<string, Handler>;
const site = 'https://asciarium.nexlein.dev';
function call(path: string, method = 'GET'): Promise<Response> {
    const handler = fn[method];
    if (!handler) throw new Error(`api/[route].ts has no ${method}`);
    const body = method === 'POST' ? '{}' : undefined;
    return handler(new Request(`${site}${path}`, { method, headers: { origin: site }, body }));
}

describe('api/', () => {
    it('is one function, api/[route].ts, exporting every method of docs/api.md', () => {
        expect(readdirSync(new URL('../api/', import.meta.url))).toEqual(['[route].ts']);
        expect(Object.keys(fn).toSorted()).toEqual([...new Set([...documented.values()].flat())].toSorted());
    });

    it('routes exactly the routes of docs/api.md, method for method', () => {
        const routed = [...ROUTES].map(([path, handlers]): [string, string[]] => [path, Object.keys(handlers)]);
        expect(methodsOf(routed)).toEqual(methodsOf(documented));
    });

    it('answers through the routes, outside production with the memory store', async () => {
        expect(await (await call('/api/health')).json()).toEqual({ status: 'ok' });
        expect(await (await call('/api/fish')).json()).toEqual({ fish: [] });
        expect(await (await call('/api/me')).json()).toEqual({ status: 'none' });
        expect(await (await call('/api/form-token')).json()).toEqual({ token: expect.stringMatching(/^v1\./) });
        // No preview address is set here, so no Origin is allowed
        expect((await call('/api/fish', 'POST')).status).toBe(403);
        expect((await call('/api/report', 'POST')).status).toBe(403);
        expect((await call('/api/nope')).status).toBe(404);
    });
});
