// The API on `npm run dev` and `npm run preview` (browser tests, Lighthouse): Vite runs no Vercel Functions, so this
// plugin answers /api/* with the same routes (server/routes/), one memory store per server and the fixed test keys
// ([ADR 0011](../docs/adr/0011-environments-and-local-api.md)). The cookie is `fish` without Secure: WebKit refuses a
// Secure cookie on http://localhost, and the `__Host-` prefix needs Secure. Writes come only from the addresses Vite
// prints; the client's address comes from the connection, as Vercel takes it, whatever the request claims.
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import type { Plugin, PreviewServer, ViteDevServer } from 'vite';
import { createFish, listFish } from '../server/routes/fish.ts';
import { formToken } from '../server/routes/form-token.ts';
import { health } from '../server/routes/health.ts';
import { me } from '../server/routes/me.ts';
import { report } from '../server/routes/report.ts';
import type { Route } from '../server/serve.ts';
import { serve } from '../server/serve.ts';
import type { SettingsResult } from '../server/settings.ts';
import { testSettings } from '../server/settings.ts';
import { MemoryStore } from '../server/store/memory.ts';

type Handler = (request: Request, result: SettingsResult) => Promise<Response>;

const run =
    (route: Route): Handler =>
    (request, result) =>
        serve(request, route, () => result);

/** Each route of docs/api.md and its methods, wired as `api/` wires them on Vercel (tests/api.test.ts checks both). */
export const ROUTES: Readonly<Record<string, Readonly<Record<string, Handler>>>> = {
    '/api/fish': { GET: run(listFish), POST: run(createFish) },
    '/api/me': { GET: run(me) },
    '/api/report': { POST: run(report) },
    '/api/form-token': { GET: run(formToken) },
    '/api/health': { GET: health }
};

/** The headers vercel.json gives every answer under /api; a route's own headers win, as on Vercel. */
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')) as {
    headers: { source: string; headers: { key: string; value: string }[] }[];
};
const API_HEADERS = vercel.headers.find((rule) => rule.source === '/api/(.*)')?.headers ?? [];

function toRequest(req: IncomingMessage & { originalUrl?: string }): Request {
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) {
        for (const one of Array.isArray(value) ? value : value === undefined ? [] : [value]) headers.append(name, one);
    }
    headers.set('x-vercel-forwarded-for', req.socket.remoteAddress ?? '');
    const method = req.method ?? 'GET';
    const body = method === 'GET' || method === 'HEAD' ? undefined : Readable.toWeb(req);
    // `duplex` lets a request stream its body; the DOM types do not know it yet
    const init = { method, headers, body, duplex: 'half' } as RequestInit;
    return new Request(new URL(req.originalUrl ?? req.url ?? '/', 'http://localhost'), init);
}

async function send(res: ServerResponse, response: Response): Promise<void> {
    res.statusCode = response.status;
    for (const { key, value } of API_HEADERS) res.setHeader(key, value);
    for (const [name, value] of response.headers) if (name !== 'set-cookie') res.setHeader(name, value);
    const cookies = response.headers.getSetCookie();
    if (cookies.length > 0) res.setHeader('Set-Cookie', cookies);
    res.end(Buffer.from(await response.arrayBuffer()));
}

/** Connect middleware: /api/* answered by the routes, anything else passed on. */
export function apiMiddleware(settings: () => SettingsResult) {
    return (req: IncomingMessage & { originalUrl?: string }, res: ServerResponse, next: (error?: unknown) => void) => {
        const path = (req.originalUrl ?? req.url ?? '').split('?')[0] ?? '';
        if (!path.startsWith('/api/')) {
            next();
            return;
        }
        const handler = ROUTES[path]?.[req.method ?? 'GET'];
        // As Vercel: an unknown address is a plain-text 404, a method the route does not take an empty 405
        if (!ROUTES[path]) {
            res.statusCode = 404;
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.end('The page could not be found\n\nNOT_FOUND\n');
            return;
        }
        if (!handler) {
            res.statusCode = 405;
            res.end();
            return;
        }
        handler(toRequest(req), settings())
            .then((response) => send(res, response))
            .catch(next);
    };
}

/** One memory store per server; writes from the addresses it serves on, known once it listens. */
function localSettings(server: ViteDevServer | PreviewServer): () => SettingsResult {
    const store = new MemoryStore();
    let result: SettingsResult | undefined;
    return () => {
        if (result) return result;
        const { local = [], network = [] } = server.resolvedUrls ?? {};
        const origins = [...local, ...network].map((url) => new URL(url).origin);
        const current: SettingsResult = { ok: true, settings: testSettings(store, origins, 'fish') };
        // Before the server listens it has no address yet: ask again on the next request
        if (server.resolvedUrls) result = current;
        return current;
    };
}

export function localApi(): Plugin {
    return {
        name: 'asciarium:local-api',
        configureServer(server) {
            server.middlewares.use(apiMiddleware(localSettings(server)));
        },
        configurePreviewServer(server) {
            server.middlewares.use(apiMiddleware(localSettings(server)));
        }
    };
}
