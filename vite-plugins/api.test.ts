import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Created, FormToken } from '../shared/api.ts';
import { issueToken } from '../server/form-token.ts';
import { INSTANCE_LIMITS } from '../server/rules.ts';
import type { SettingsResult } from '../server/settings.ts';
import { testSettings } from '../server/settings.ts';
import { MemoryStore } from '../server/store/memory.ts';
import { apiMiddleware, vercelHeaders } from './api.ts';
import { NEMO } from '../tests/fixtures.ts';

let site = '';
let settings: Extract<SettingsResult, { ok: true }>['settings'];
const server = createServer((req, res) => {
    apiMiddleware(() => ({ ok: true, settings }))(req, res, () => {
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
        const sent = Array.from({ length: INSTANCE_LIMITS.perAddressDay + 1 }, () => fetch(`${site}/api/form-token`));
        const statuses = (await Promise.all(sent)).map(({ status }) => status);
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
            // oxlint-disable-next-line no-await-in-loop -- the limit counts requests in the order they come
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

    it('passes anything outside /api on to Vite', async () => {
        expect((await fetch(`${site}/`)).status).toBe(299);
        expect((await fetch(`${site}/apix`)).status).toBe(299);
    });
});
