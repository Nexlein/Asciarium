import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { fishAsked } from '../server/fish-page.ts';
import { LETTERS, PARTS, WATERS } from '../server/picture/sheets.ts';
import { ROUTES } from '../server/router.ts';
import { SITE } from '../shared/site.ts';
import { fishPage, fishPicture } from '../src/core/fish-page.ts';
import { LANGS, localizedPath } from '../src/core/lang.ts';
import vercel from '../vercel.json' with { type: 'json' };
import { outputFile } from '../vite-plugins/pages.ts';

// The built homes, each one its own path here: no unit test builds the site
vi.mock('node:fs/promises', () => ({ readFile: (file: string) => Promise.resolve(file) }));

const doc = readFileSync(new URL('../docs/api.md', import.meta.url), 'utf8');
/** The methods of each route in the table of docs/api.md: `/api/fish` → GET, POST. */
const documented = new Map<string, string[]>();
for (const [, method = '', path = ''] of doc.matchAll(/^\| `(GET|POST|PATCH) (\/api\/[\w-]+(?:\/\{\w+\})*)`/gm)) {
    documented.set(path, [...(documented.get(path) ?? []), method]);
}

/** Routes and their methods, the methods in order, to compare two tables. */
function methodsOf(routes: Iterable<[string, string[]]>): Record<string, string[]> {
    return Object.fromEntries([...routes].map(([path, names]) => [path, names.toSorted()]));
}

const fn = await import('../api/index.ts');
function call(path: string, method = 'GET'): Promise<Response> {
    const body = method === 'POST' ? '{}' : undefined;
    return fn.default.fetch(new Request(`${SITE}${path}`, { method, headers: { origin: SITE }, body }));
}

describe('api/', () => {
    it("is one function, api/index.ts, that vercel.json sends every address under /api and each fish's page to, as sent", () => {
        expect(readdirSync(new URL('../api/', import.meta.url))).toEqual(['index.ts']);
        // A rewrite with unnamed groups adds no query to the URL, unlike a dynamic file name in brackets (ADR 0011)
        expect(vercel.rewrites).toEqual([
            { source: '/api/(.*)', destination: '/api' },
            { source: '/(fish|fr/fish)/(0|[1-9]\\d{0,9})(\\.png)?', destination: '/api' }
        ]);
        const pages = new RegExp(`^${vercel.rewrites[1]?.source}$`);
        for (const path of [
            ...LANGS.flatMap((lang) =>
                [0, 42, 9_999_999_999].flatMap((number) => [fishPage(number, lang), fishPicture(number, lang)])
            ),
            '/',
            '/fish/',
            '/fish/042',
            '/fish/042.png',
            '/fish/42.jpg',
            '/fish/42.png.png',
            '/fish/Nemo',
            '/fish/42/',
            '/fish/12345678901',
            '/de/fish/42',
            '/api/fish/42'
        ])
            expect(pages.test(path), path).toBe(fishAsked(path) !== undefined);
    });

    it("has every language's home beside it, which answers a fish's page, and what its picture is drawn from", async () => {
        const homes = LANGS.map((lang) => outputFile(localizedPath('/', lang)));
        expect(vercel.functions['api/index.ts'].includeFiles).toBe(
            `{${homes.map((home) => `dist/${home}`).join(',')},server/picture/*.png}`
        );
        const drawn = readdirSync(new URL('../server/picture/', import.meta.url)).filter((file) =>
            file.endsWith('.png')
        );
        expect(drawn.toSorted()).toEqual([LETTERS.file, PARTS.file, ...Object.values(WATERS)].toSorted());
        const pages = LANGS.map(async (lang) => (await call(fishPage(42, lang))).text());
        expect(await Promise.all(pages)).toEqual(homes.map((home) => resolve('dist', home)));
    });

    it('takes every method through one fetch export, so the router answers each one, 405 included', async () => {
        expect(Object.keys(fn)).toEqual(['default']);
        expect(Object.keys(fn.default)).toEqual(['fetch']);
        for (const method of ['PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']) {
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
        // Each route's answer: server/router.test.ts. Here, what the function adds: its settings and its store
        expect(await (await call('/api/health')).json()).toEqual({ status: 'ok' });
        // No preview address is set here, so no Origin is allowed
        expect((await call('/api/fish', 'POST')).status).toBe(403);
        expect((await call('/api/report', 'POST')).status).toBe(403);
        expect((await call('/api/me', 'PATCH')).status).toBe(403);
        expect((await call('/api/nope')).status).toBe(404);
    });
});
