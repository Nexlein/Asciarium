import { describe, expect, it } from 'vitest';
import { checkJsonType, checkOrigin, fail, json, noContent, readBody, readWrite, refuseUncached } from './http.ts';
import { BODY_MAX } from './rules.ts';

const url = 'https://asciarium.nexlein.dev/api/fish';
const post = (init: RequestInit & { headers?: Record<string, string> } = {}) =>
    new Request(url, { method: 'POST', ...init });

describe('answers', () => {
    it('are JSON that no cache keeps, unless the route says otherwise', async () => {
        const response = json({ a: 1 });
        expect(response.status).toBe(200);
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        expect(await response.json()).toEqual({ a: 1 });
        expect(json({}, 200, { 'Cache-Control': 's-maxage=15' }).headers.get('Cache-Control')).toBe('s-maxage=15');
        expect(json({}, 200, { 'cache-control': 's-maxage=15' }).headers.get('Cache-Control')).toBe('s-maxage=15');
    });

    it('say 204 with nothing, and no cache keeps them', async () => {
        const response = noContent();
        expect(response.status).toBe(204);
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        expect(await response.text()).toBe('');
    });

    it('give each error code its status', async () => {
        const response = fail({ error: 'bad-name', reason: 'no-letter' });
        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({ error: 'bad-name', reason: 'no-letter' });
        expect(fail({ error: 'tank-full' }).status).toBe(429);
    });
});

describe('refuseUncached', () => {
    it('lets a plain address through and refuses any query string, even an empty one', () => {
        expect(refuseUncached(new Request(url))).toBeUndefined();
        expect(refuseUncached(new Request(`${url}?x=1`))?.status).toBe(400);
        expect(refuseUncached(new Request(`${url}?a`))?.status).toBe(400);
        expect(refuseUncached(new Request(`${url}?`))?.status).toBe(400);
    });

    it('refuses an Authorization header, which the edge never answers from its cache', () => {
        expect(refuseUncached(new Request(url, { headers: { authorization: 'x' } }))?.status).toBe(400);
        expect(refuseUncached(new Request(url, { headers: { Authorization: '' } }))?.status).toBe(400);
        expect(refuseUncached(new Request(url, { headers: { cookie: 'a=b', pragma: 'no-cache' } }))).toBeUndefined();
    });

    it.each(['*/*', 'application/json'])('lets Accept %s through, as with none', (accept) => {
        expect(refuseUncached(new Request(url, { headers: { accept } }))).toBeUndefined();
    });

    it.each(['text/html,application/json;q=0.9,*/*;q=0.8', 'application/json, */*', 'x/1', ''])(
        'refuses any other Accept, which the edge keeps apart: %j',
        (accept) => {
            expect(refuseUncached(new Request(url, { headers: { accept } }))?.status).toBe(400);
        }
    );
});

describe('checkOrigin', () => {
    const origins = ['https://asciarium.nexlein.dev'];

    it('takes exactly an allowed origin', () => {
        expect(checkOrigin(post({ headers: { origin: 'https://asciarium.nexlein.dev' } }), origins)).toBeUndefined();
    });

    it.each([
        ['no Origin', undefined],
        ['another site of the domain', 'https://nexlein.dev'],
        ['a look-alike', 'https://asciarium.nexlein.dev.evil.test'],
        ['http', 'http://asciarium.nexlein.dev'],
        ['a trailing slash', 'https://asciarium.nexlein.dev/'],
        ['null', 'null']
    ])('refuses %s with 403', async (_label, origin) => {
        const response = checkOrigin(post({ headers: origin ? { origin } : {} }), origins);
        expect(response?.status).toBe(403);
        expect(await response?.json()).toEqual({ error: 'bad-origin' });
    });
});

describe('checkJsonType', () => {
    it.each([['application/json'], ['application/json; charset=utf-8'], ['Application/JSON']])('takes %s', (type) => {
        expect(checkJsonType(post({ headers: { 'content-type': type } }))).toBeUndefined();
    });

    it.each([['text/plain'], ['application/x-www-form-urlencoded'], ['multipart/form-data'], ['']])(
        'refuses "%s": a form a page can send without asking',
        (type) => {
            expect(checkJsonType(post({ headers: type ? { 'content-type': type } : {} }))?.status).toBe(400);
        }
    );
});

describe('readBody', () => {
    it('reads a body up to the cap, its length declared or not, and an empty one', async () => {
        const body = 'x'.repeat(BODY_MAX);
        expect(await readBody(post({ body }))).toBe(body);
        expect(await readBody(post({ body, headers: { 'content-length': String(BODY_MAX) } }))).toBe(body);
        expect(await readBody(post())).toBe('');
    });

    it('refuses a body over the cap', async () => {
        expect(await readBody(post({ body: 'x'.repeat(BODY_MAX + 1) }))).toBeUndefined();
    });

    it('refuses a declared length over the cap without reading', async () => {
        const request = post({ body: 'x', headers: { 'content-length': String(BODY_MAX + 1) } });
        expect(await readBody(request)).toBeUndefined();
    });

    it('refuses a declared length that is not a number', async () => {
        expect(await readBody(post({ body: 'x', headers: { 'content-length': 'abc' } }))).toBeUndefined();
    });

    it('stops reading a stream that grows past the cap', async () => {
        let pulled = 0;
        const body = new ReadableStream<Uint8Array>({
            pull(controller) {
                pulled += 1;
                controller.enqueue(new Uint8Array(1024));
            }
        });
        expect(
            await readBody(new Request(url, { method: 'POST', body, duplex: 'half' } as RequestInit))
        ).toBeUndefined();
        expect(pulled).toBeLessThan(10);
    });

    it('counts bytes, not characters', async () => {
        expect(await readBody(post({ body: 'é'.repeat(BODY_MAX / 2 + 1) }))).toBeUndefined();
    });
});

describe('readWrite', () => {
    const origin = 'https://asciarium.nexlein.dev';
    const write = (body: Uint8Array) => post({ body, headers: { origin, 'content-type': 'application/json' } });

    it('answers 400 for a body that is not UTF-8 and so not JSON, instead of throwing', async () => {
        const answer = await readWrite(write(new Uint8Array([0xff, 0x7b, 0x7d])), [origin]);
        expect(answer).toBeInstanceOf(Response);
        expect((answer as Response).status).toBe(400);
    });

    it('reads a byte that is not UTF-8 inside a string as the replacement character', async () => {
        const bytes = new Uint8Array([0x7b, 0x22, 0x61, 0x22, 0x3a, 0x22, 0xff, 0x22, 0x7d]);
        expect(await readWrite(write(bytes), [origin])).toEqual({ a: '\uFFFD' });
    });
});
