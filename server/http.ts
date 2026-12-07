// The request checks that need no Redis, and the answers ([ADR 0007](../docs/adr/0007-no-captcha.md),
// [API](../docs/api.md)). Each check answers undefined when the request passes, or the error response to send.
import { ERRORS } from '../shared/api.ts';
import type { ApiError } from '../shared/api.ts';
import { BODY_MAX } from './rules.ts';

/** A JSON answer that no cache keeps, unless `headers` set another `Cache-Control` (in any case). */
export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
    const all = new Headers(headers);
    if (!all.has('cache-control')) all.set('Cache-Control', 'no-store');
    return Response.json(body, { status, headers: all });
}

/** The `Cache-Control` of an answer for one visitor only. */
export const PRIVATE: Readonly<Record<string, string>> = { 'Cache-Control': 'private, no-store' };

/** 204: taken, nothing to say. */
export function noContent(): Response {
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}

/** The error answer for a code, with the status `ERRORS` gives it. */
export function fail(body: ApiError): Response {
    return json(body, ERRORS[body.error]);
}

/** The `Accept` values the list and health take: none, curl's and the page's. Vercel's CDN keeps an answer for each
 * value it meets (https://vercel.com/docs/caching/cdn-cache), so any other would reach the store. */
const ACCEPTS: ReadonlySet<string | null> = new Set([null, '*/*', 'application/json']);

/** Refuses what would get past the edge cache of the list and health: any query string, an `Authorization` header,
 * with which Vercel's CDN never answers from its cache (https://vercel.com/docs/caching/cdn-cache), and an `Accept` it
 * would keep apart. */
export function refuseUncached(request: Request): Response | undefined {
    // A lone `?` leaves `URL.search` empty, yet the edge would keep it apart
    const uncached =
        request.url.includes('?') ||
        request.headers.has('authorization') ||
        !ACCEPTS.has(request.headers.get('accept'));
    return uncached ? fail({ error: 'bad-request' }) : undefined;
}

/** A write needs an Origin, exactly one of the environment's. */
export function checkOrigin(request: Request, origins: readonly string[]): Response | undefined {
    const origin = request.headers.get('origin');
    return origin !== null && origins.includes(origin) ? undefined : fail({ error: 'bad-origin' });
}

/** The body must be declared as JSON, before anything parses it. */
export function checkJsonType(request: Request): Response | undefined {
    const type = request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
    return type === 'application/json' ? undefined : fail({ error: 'bad-request' });
}

/** The body as text, read up to `BODY_MAX` bytes: undefined when it is larger, without reading the rest. */
export async function readBody(request: Request): Promise<string | undefined> {
    const declared = Number(request.headers.get('content-length') ?? 0);
    if (!Number.isFinite(declared) || declared > BODY_MAX) return undefined;
    if (!request.body) return '';
    const chunks: Uint8Array[] = [];
    let size = 0;
    // Leaving the loop early cancels the stream: the rest is never read
    for await (const chunk of request.body) {
        size += chunk.byteLength;
        if (size > BODY_MAX) return undefined;
        chunks.push(chunk);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(Buffer.concat(chunks));
}

/** A JSON object from a body, or undefined: anything else (a list, a string, broken JSON) is refused. */
export function parseObject(text: string): Record<string, unknown> | undefined {
    try {
        const value: unknown = JSON.parse(text);
        return typeof value === 'object' && value !== null && !Array.isArray(value)
            ? (value as Record<string, unknown>)
            : undefined;
    } catch {
        return undefined;
    }
}

/** The checks every write starts with, in the order of ADR 0007: the body's size, the Origin, the content type, then a
 * JSON object. The object, or the error answer. */
export async function readWrite(
    request: Request,
    origins: readonly string[]
): Promise<Record<string, unknown> | Response> {
    const text = await readBody(request);
    if (text === undefined) return fail({ error: 'bad-request' });
    const refused = checkOrigin(request, origins) ?? checkJsonType(request);
    if (refused) return refused;
    return parseObject(text) ?? fail({ error: 'bad-request' });
}
