// The API on `npm run dev` and `npm run preview` (browser tests, Lighthouse): Vite runs no Vercel Functions, so this
// plugin answers /api/* through the same table as `api/index.ts` (server/router.ts), with one memory store per server
// (the preview's filled with fish for Lighthouse when `PREVIEW_FISH` asks) and the fixed test keys
// ([ADR 0011](../docs/adr/0011-environments-and-local-api.md)). The cookie is `fish` without Secure: WebKit refuses a
// Secure cookie on http://localhost, and the `__Host-` prefix needs Secure. Writes come only from the addresses Vite
// prints; the client's address comes from the connection, as Vercel takes it, whatever the request claims.
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import type { Plugin, PreviewServer, ViteDevServer } from 'vite';
import { InstanceLimit } from '../server/instance-limit.ts';
import { answer } from '../server/router.ts';
import type { SettingsResult } from '../server/settings.ts';
import { testSettings } from '../server/settings.ts';
import { MemoryStore } from '../server/store/memory.ts';
import type { Backup } from '../server/store/store.ts';
import { latest } from '../tests/fixtures.ts';

const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')) as {
    headers: { source: string; headers: { key: string; value: string }[] }[];
};

/** The headers vercel.json gives the addresses of `source`, by name; a rule that is not there throws. */
export function vercelHeaders(source: string): Record<string, string> {
    const rule = vercel.headers.find((one) => one.source === source);
    if (!rule) throw new Error(`vercel.json: no headers for ${source}`);
    return Object.fromEntries(rule.headers.map(({ key, value }) => [key, value]));
}

/** The headers vercel.json gives every answer under /api; a route's own headers win, as on Vercel. */
const API_HEADERS = vercelHeaders('/api/(.*)');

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
    for (const [key, value] of Object.entries(API_HEADERS)) res.setHeader(key, value);
    for (const [name, value] of response.headers) if (name !== 'set-cookie') res.setHeader(name, value);
    const cookies = response.headers.getSetCookie();
    if (cookies.length > 0) res.setHeader('Set-Cookie', cookies);
    res.end(Buffer.from(await response.arrayBuffer()));
}

/** A local run counts nothing per network: one developer reloads all day from one address, and the memory store spends
 * no command ([ADR 0020](../docs/adr/0020-command-budget-per-network.md)). */
const UNCOUNTED = new InstanceLimit({ perAddressDay: Infinity, perBlockDay: Infinity, networksKept: 0 });

/** Connect middleware: /api/* answered by the routes, anything else passed on. */
export function apiMiddleware(settings: () => SettingsResult) {
    return (req: IncomingMessage & { originalUrl?: string }, res: ServerResponse, next: (error?: unknown) => void) => {
        const path = (req.originalUrl ?? req.url ?? '').split('?')[0] ?? '';
        if (!path.startsWith('/api/')) {
            next();
            return;
        }
        answer(toRequest(req), settings, UNCOUNTED)
            .then((response) => send(res, response))
            .catch(next);
    };
}

/** The most fish `PREVIEW_FISH` may ask for. */
const PREVIEW_FISH_MAX = 1000;

/** What `PREVIEW_FISH=<count>` asks the preview's store to start with: that many of the tests' fish
 * (tests/fixtures.ts), so Lighthouse measures a tank that swims (its step in .github/workflows/ci.yml,
 * [ADR 0055](../docs/adr/0055-lighthouse-measures-a-tank-with-fish.md)). Unset or empty, nothing. Only `vite preview`
 * reads it (localApi): the dev server and Vercel's functions never do, and production makes its store in
 * server/settings.ts. */
export function previewFish(value: string | undefined): Backup | undefined {
    if (value === undefined || value === '') return undefined;
    const count = Number(value);
    if (!Number.isInteger(count) || count < 1 || count > PREVIEW_FISH_MAX) {
        throw new Error(`PREVIEW_FISH: a number of fish from 1 to ${PREVIEW_FISH_MAX}, not "${value}"`);
    }
    return { version: 1, made: count, fish: latest(count).map((fish) => ({ status: 'swimming', fish })), waiting: [] };
}

/** One memory store per server, filled from `start` if given; writes from the addresses it serves on, known once it
 * listens. */
function localSettings(server: ViteDevServer | PreviewServer, start?: Backup): () => SettingsResult {
    const store = new MemoryStore();
    // An empty memory store loads at once
    if (start) void store.load(start);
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
            server.middlewares.use(apiMiddleware(localSettings(server, previewFish(process.env.PREVIEW_FISH))));
        }
    };
}
