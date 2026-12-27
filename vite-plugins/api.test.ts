import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { posix, resolve } from 'node:path';
import type { PreviewServer, ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Created, FishList, FormToken } from '../shared/api.ts';
import vercelFunction from '../api/index.ts';
import { issueToken } from '../server/form-token.ts';
import { INSTANCE_LIMITS } from '../server/rules.ts';
import type { SettingsResult } from '../server/settings.ts';
import { testSettings } from '../server/settings.ts';
import { MemoryStore } from '../server/store/memory.ts';
import { apiMiddleware, localApi, previewFish, vercelHeaders } from './api.ts';
import { NEMO, newFish } from '../tests/fixtures.ts';

let site = '';
let settings: Extract<SettingsResult, { ok: true }>['settings'];
const home = (lang: string) => Promise.resolve(`<title>The home, ${lang}</title>`);
const server = createServer((req, res) => {
    apiMiddleware(() => ({ ok: true, settings }), home, { 'X-Frame-Options': 'DENY' })(req, res, () => {
        res.statusCode = 299;
        res.end('next');
    });
});

beforeAll(async () => {
    await new Promise<void>((listening) => {
        server.listen(0, '127.0.0.1', listening);
    });
    site = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    settings = testSettings(new MemoryStore(), [site], 'fish');
});

afterAll(() => {
    server.close();
});

const fishBody = (more: Record<string, unknown> = {}) => ({
    name: 'Nemo',
    ...NEMO,
    token: issueToken(settings.formKey, Date.now() - 10_000),
    website: '',
    ...more
});
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${site}${path}`, {
        method: 'POST',
        headers: { origin: site, 'content-type': 'application/json', ...headers },
        body: typeof body === 'string' ? body : JSON.stringify(body)
    });

describe('vercelHeaders', () => {
    it('reads the headers of a vercel.json rule by its source, and throws for a rule that is not there', () => {
        expect(vercelHeaders('/api/(.*)')).toHaveProperty('Cache-Control', 'no-store');
        expect(() => vercelHeaders('/nowhere/(.*)')).toThrow('vercel.json: no headers for /nowhere/(.*)');
    });
});

describe('the local API', () => {
    it('counts nothing per network: one developer reloads all day from one address', async () => {
        const statuses: number[] = [];
        // 100 at once: Windows refuses the connections past some 230 waiting, whatever the server asks for
        while (statuses.length <= INSTANCE_LIMITS.perAddressDay) {
            const sent = Array.from({ length: 100 }, () => fetch(`${site}/api/form-token`));
            statuses.push(...(await Promise.all(sent)).map(({ status }) => status));
        }
        expect(statuses.filter((status) => status !== 200)).toEqual([]);
    });

    it('answers the routes, with the /api headers of vercel.json under their own', async () => {
        const response = await fetch(`${site}/api/health`);
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ status: 'ok' });
        expect(response.headers.get('cache-control')).toBe('s-maxage=300');
        expect(response.headers.get('cross-origin-resource-policy')).toBe('same-origin');
        expect(response.headers.get('access-control-allow-origin')).toBeNull();
        const token = await fetch(`${site}/api/form-token`);
        expect(token.headers.get('cache-control')).toBe('private, no-store');
        expect(((await token.json()) as FormToken).token).toMatch(/^v1\./);
    });

    it('makes a fish with a cookie the browser keeps on http, and finds it again', async () => {
        const made = await post('/api/fish', fishBody());
        expect(made.status).toBe(201);
        const { fish } = (await made.json()) as Created;
        const cookie = made.headers.get('set-cookie') ?? '';
        expect(cookie).toMatch(/^fish=v1\./);
        expect(cookie).not.toContain('Secure');
        const me = await fetch(`${site}/api/me`, { headers: { cookie: cookie.split(';')[0] ?? '' } });
        expect(await me.json()).toEqual({ status: 'swimming', fish });
        expect(me.headers.getSetCookie()).toHaveLength(1);
    });

    it('takes the address from the connection, never from the request', async () => {
        const local = testSettings(new MemoryStore(), [site], 'fish');
        settings = local;
        const statuses: number[] = [];
        for (let made = 0; made < 11; made += 1) {
            const spoofed = { 'x-vercel-forwarded-for': `198.51.${made}.7`, 'x-forwarded-for': `192.0.2.${made}` };
            statuses.push((await post('/api/fish', fishBody(), spoofed)).status);
        }
        expect(statuses.filter((status) => status === 201)).toHaveLength(10);
        expect(statuses.at(-1)).toBe(429);
    });

    it('refuses what the routes refuse: a body too large, another origin, a query on the list', async () => {
        expect((await post('/api/fish', fishBody({ name: 'x'.repeat(3000) }))).status).toBe(400);
        expect((await post('/api/fish', fishBody(), { origin: 'http://localhost:1' })).status).toBe(403);
        expect((await fetch(`${site}/api/fish?x=1`)).status).toBe(400);
    });

    it('answers as the function does an unknown address (404) and a method a route does not take (405)', async () => {
        const unknown = await fetch(`${site}/api/nope`);
        expect(unknown.status).toBe(404);
        expect(await unknown.json()).toEqual({ error: 'not-found' });
        const put = await fetch(`${site}/api/fish`, { method: 'PUT' });
        expect(put.status).toBe(405);
        expect(put.headers.get('allow')).toBe('GET, POST');
        expect(await put.text()).toBe('');
    });

    it("answers a fish's page as the function does, with the server's headers for a page and none of /api's", async () => {
        await settings.store.create(newFish());
        const page = await fetch(`${site}/fr/fish/0`);
        expect(await page.text()).toBe('<title>Nemo n°\u00a00 · Asciarium</title>');
        expect(page.headers.get('x-frame-options')).toBe('DENY');
        expect(page.headers.get('cross-origin-resource-policy')).toBeNull();
        expect(await (await fetch(`${site}/fish/99`)).text()).toBe('<title>The home, en</title>');
        const picture = await fetch(`${site}/fish/0.png`);
        expect(picture.headers.get('content-type')).toBe('image/png');
        expect(
            Buffer.from(await picture.arrayBuffer())
                .subarray(1, 4)
                .toString()
        ).toBe('PNG');
    });

    it("passes anything outside /api and the fish's pages on to Vite", async () => {
        for (const path of ['/', '/apix', '/fish/', '/fish/042'])
            expect((await fetch(`${site}${path}`)).status, path).toBe(299);
    });
});

type Middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => void;

/** The fish the local API lists on a server of this kind, started with these variables. */
async function listed(kind: 'configureServer' | 'configurePreviewServer', env: Record<string, string>) {
    let middleware: Middleware | undefined;
    const fake = {
        middlewares: { use: (handler: Middleware) => (middleware = handler) },
        resolvedUrls: { local: ['http://localhost:4180/'], network: [] },
        config: { preview: {} }
    } as unknown as ViteDevServer & PreviewServer;
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    const hook = localApi()[kind] as (server: ViteDevServer & PreviewServer) => void;
    hook(fake);
    vi.unstubAllEnvs();
    const local = createServer((req, res) => middleware?.(req, res, () => res.end()));
    await new Promise<void>((listening) => {
        local.listen(0, '127.0.0.1', listening);
    });
    const response = await fetch(`http://127.0.0.1:${(local.address() as AddressInfo).port}/api/fish`);
    local.close();
    return ((await response.json()) as FishList).fish;
}

/** What the files deployed to Vercel import, from api/ down: every file reached through a relative import, static,
 * for its side effects only or dynamic with a literal path. A path built at runtime is not followed. */
function deployed(): Set<string> {
    const ROOT = resolve(import.meta.dirname, '..');
    const files = new Set(
        execFileSync('git', ['ls-files', 'api'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean)
    );
    for (const file of files) {
        for (const [, specifier = ''] of readFileSync(resolve(ROOT, file), 'utf8').matchAll(
            /(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g
        ))
            files.add(posix.join(posix.dirname(file), specifier));
    }
    return files;
}

describe("the preview's fish, for Lighthouse (PREVIEW_FISH)", () => {
    it("are that many of the tests' fish, all swimming; none when unset; any other value refused", () => {
        const start = previewFish('60');
        expect(start?.fish).toHaveLength(60);
        expect(start?.fish.every(({ status }) => status === 'swimming')).toBe(true);
        expect(start?.made).toBe(60);
        expect(previewFish(undefined)).toBeUndefined();
        expect(previewFish('')).toBeUndefined();
        for (const wrong of ['0', '-3', '2.5', 'many', '1001'])
            expect(() => previewFish(wrong), wrong).toThrow('PREVIEW_FISH');
    });

    it('fill the store of `vite preview` only, never the dev server', async () => {
        expect(await listed('configurePreviewServer', { PREVIEW_FISH: '12' })).toHaveLength(12);
        expect(await listed('configurePreviewServer', {})).toEqual([]);
        expect(await listed('configureServer', { PREVIEW_FISH: '12' })).toEqual([]);
    });

    it('can never fill production: no deployed file reads it or imports the local API, and the function lists none', async () => {
        const files = deployed();
        expect(files).toContain('server/router.ts');
        expect([...files].filter((file) => file.startsWith('vite-plugins/') || file.startsWith('tests/'))).toEqual([]);
        expect(
            [...files].filter((file) =>
                readFileSync(resolve(import.meta.dirname, '..', file), 'utf8').includes('PREVIEW_FISH')
            )
        ).toEqual([]);
        // The function as Vercel calls it, on a preview with the variable set: its store starts empty
        for (const [name, value] of Object.entries({ VERCEL: '1', VERCEL_ENV: 'preview', PREVIEW_FISH: '60' }))
            vi.stubEnv(name, value);
        try {
            const list = await vercelFunction.fetch(new Request('https://preview.example/api/fish'));
            expect(((await list.json()) as FishList).fish).toEqual([]);
        } finally {
            vi.unstubAllEnvs();
        }
    });
});
