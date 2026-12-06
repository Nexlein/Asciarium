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

const fn = await import('../api/index.ts');
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')) as { rewrites?: unknown };
const site = 'https://asciarium.nexlein.dev';
function call(path: string, method = 'GET'): Promise<Response> {
    const body = method === 'POST' ? '{}' : undefined;
    return fn.default.fetch(new Request(`${site}${path}`, { method, headers: { origin: site }, body }));
}

describe('api/', () => {
    it('is one function, api/index.ts, that vercel.json sends every address under /api to, as sent', () => {
        expect(readdirSync(new URL('../api/', import.meta.url))).toEqual(['index.ts']);
        // A rewrite with an unnamed group adds no query to the URL, unlike a dynamic file name in brackets (ADR 0011)
        expect(vercel.rewrites).toEqual([{ source: '/api/(.*)', destination: '/api' }]);
    });

    it('takes every method through one fetch export, so the router answers each one, 405 included', async () => {
        expect(Object.keys(fn)).toEqual(['default']);
        expect(Object.keys(fn.default)).toEqual(['fetch']);
        for (const method of ['PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']) {
            // oxlint-disable-next-line no-await-in-loop -- one method after the other, each named on failure
            const refused = await call('/api/fish', method);
            expect(refused.status, method).toBe(405);
            expect(refused.headers.get('allow'), method).toBe('GET, POST');
        }
        expect((await call('/api/health', 'POST')).headers.get('allow')).toBe('GET');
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
