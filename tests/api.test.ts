import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ROUTES } from '../vite-plugins/api.ts';

const doc = readFileSync(new URL('../docs/api.md', import.meta.url), 'utf8');
/** The methods of each route in the table of docs/api.md: `/api/fish` → GET, POST. */
const documented = new Map<string, string[]>();
for (const [, method = '', path = ''] of doc.matchAll(/^\| `(GET|POST) (\/api\/[\w-]+)`/gm)) {
    documented.set(path, [...(documented.get(path) ?? []), method]);
}
const files = readdirSync(new URL('../api/', import.meta.url)).filter((file) => file.endsWith('.ts'));

/** Routes and their methods, the methods in order, to compare two tables. */
function methodsOf(routes: Iterable<[string, string[]]>): Record<string, string[]> {
    return Object.fromEntries([...routes].map(([path, names]) => [path, names.toSorted()]));
}

type Handler = (request: Request) => Promise<Response>;
async function handler(path: string, method: string): Promise<Handler> {
    const module = (await import(`../api/${path.slice('/api/'.length)}.ts`)) as Record<string, Handler | undefined>;
    const found = module[method];
    if (!found) throw new Error(`${path} has no ${method}`);
    return found;
}

describe('api/', () => {
    it('has a file for each route of docs/api.md, exporting exactly its methods', async () => {
        expect(files.map((file) => `/api/${file.slice(0, -3)}`).toSorted()).toEqual([...documented.keys()].toSorted());
        for (const [path, methods] of documented) {
            // oxlint-disable-next-line no-await-in-loop -- one module after the other keeps a failure readable
            const module = (await import(`../api/${path.slice('/api/'.length)}.ts`)) as object;
            expect(Object.keys(module).toSorted(), path).toEqual(methods.toSorted());
        }
    });

    it('matches the local API of vite dev and preview, route for route and method for method', () => {
        const local = Object.entries(ROUTES).map(([path, handlers]): [string, string[]] => [
            path,
            Object.keys(handlers)
        ]);
        expect(methodsOf(local)).toEqual(methodsOf(documented));
    });

    it('answers through the routes, outside production with the memory store', async () => {
        const site = 'https://asciarium.nexlein.dev';
        const health = await (await handler('/api/health', 'GET'))(new Request(`${site}/api/health`));
        expect(await health.json()).toEqual({ status: 'ok' });
        const list = await (await handler('/api/fish', 'GET'))(new Request(`${site}/api/fish`));
        expect(await list.json()).toEqual({ fish: [] });
        const me = await (await handler('/api/me', 'GET'))(new Request(`${site}/api/me`));
        expect(await me.json()).toEqual({ status: 'none' });
        const token = await (await handler('/api/form-token', 'GET'))(new Request(`${site}/api/form-token`));
        expect(await token.json()).toEqual({ token: expect.stringMatching(/^v1\./) });
        // No preview address is set here, so no Origin is allowed
        const post = await (
            await handler('/api/fish', 'POST')
        )(new Request(`${site}/api/fish`, { method: 'POST', headers: { origin: site }, body: '{}' }));
        expect(post.status).toBe(403);
        const reported = await (
            await handler('/api/report', 'POST')
        )(new Request(`${site}/api/report`, { method: 'POST', headers: { origin: site }, body: '{}' }));
        expect(reported.status).toBe(403);
    });
});
