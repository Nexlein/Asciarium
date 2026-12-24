// What the API runs with, picked by the environment and not by the variables alone
// ([ADR 0011](../docs/adr/0011-environments-and-local-api.md)): production needs Upstash and the three keys, or the API
// answers 500; previews and every other run use the memory store and fixed keys, even if production variables reach
// them. A run without VERCEL_ENV that holds the owner's keys is production with its system variables hidden: 500 too.
import { createHash } from 'node:crypto';
import type { CookieSettings } from './cookie.ts';
import { MemoryStore } from './store/memory.ts';
import { RedisStore } from './store/redis.ts';
import type { Store } from './store/store.ts';
import { SITE } from '../shared/site.ts';

export interface Settings {
    /** The exact origins a write may come from. */
    origins: readonly string[];
    cookie: CookieSettings;
    formKey: Uint8Array;
    ipKey: Uint8Array;
    store: Store;
}

/** The settings, or the names of the variables that are missing or wrong (never their values). */
export type SettingsResult = { ok: true; settings: Settings } | { ok: false; problems: string[] };

/** A key from `openssl rand -base64 32`: base64, 32 bytes at least. */
const KEY_BYTES = 32;
/** What a bearer token is written with (RFC 6750). Anything else came with the paste: a line break inside makes `fetch`
 * throw an error that holds the whole token, which serve.ts would log and the moderation script print. */
export const BEARER_TOKEN = /^[\w.~+/=-]+$/;
/** The owner's keys: set on Vercel for Production only, never on a preview, a local run or a test. */
const KEYS = ['ASCIARIUM_COOKIE_KEY', 'ASCIARIUM_FORM_KEY', 'ASCIARIUM_IP_KEY'];

function readKey(value: string | undefined): Uint8Array | undefined {
    if (!value || !/^[A-Za-z0-9+/]+={0,2}$/.test(value.trim())) return undefined;
    const key = Buffer.from(value.trim(), 'base64');
    return key.length >= KEY_BYTES ? key : undefined;
}

/** A fixed key for runs that hold no secret: it can sign nothing production accepts. */
function testKey(purpose: string): Uint8Array {
    return createHash('sha256').update(`asciarium ${purpose} key, never in production`).digest();
}

/** The cookie and the keys of every run but production: previews, the local API (cookie `fish`), the tests. */
export function testSettings(store: Store, origins: readonly string[], cookieName = '__Host-fish'): Settings {
    return {
        origins,
        cookie: { name: cookieName, secure: cookieName.startsWith('__Host-'), key: testKey('cookie') },
        formKey: testKey('form'),
        ipKey: testKey('ip'),
        store
    };
}

function productionSettings(env: Record<string, string | undefined>): SettingsResult {
    const problems: string[] = [];
    const url = env.KV_REST_API_URL?.trim() ?? '';
    if (!/^https:\/\/[^\s/]+\/?$/.test(url)) problems.push('KV_REST_API_URL: missing, or not an https address');
    const token = env.KV_REST_API_TOKEN?.trim() ?? '';
    if (!BEARER_TOKEN.test(token)) problems.push('KV_REST_API_TOKEN: missing, or badly pasted (a space, a quote)');
    const keys = Object.fromEntries(
        KEYS.map((name) => {
            const key = readKey(env[name]);
            if (!key) problems.push(`${name}: missing, or not base64 of ${KEY_BYTES} bytes or more`);
            return [name, key];
        })
    );
    const previous = env.ASCIARIUM_COOKIE_KEY_PREVIOUS;
    const previousKey = previous ? readKey(previous) : undefined;
    if (previous && !previousKey)
        problems.push(`ASCIARIUM_COOKIE_KEY_PREVIOUS: not base64 of ${KEY_BYTES} bytes or more`);
    const [cookieKey, formKey, ipKey] = [keys.ASCIARIUM_COOKIE_KEY, keys.ASCIARIUM_FORM_KEY, keys.ASCIARIUM_IP_KEY];
    if (problems.length > 0 || !cookieKey || !formKey || !ipKey) return { ok: false, problems };
    return {
        ok: true,
        settings: {
            origins: [SITE],
            cookie: { name: '__Host-fish', secure: true, key: cookieKey, ...(previousKey ? { previousKey } : {}) },
            formKey,
            ipKey,
            store: new RedisStore(url, token)
        }
    };
}

/** The settings of a run, from its environment variables. */
export function readSettings(env: Record<string, string | undefined>): SettingsResult {
    if (env.VERCEL_ENV === 'production') return productionSettings(env);
    // Production with its system variables not exposed (Vercel's docs tie VERCEL to that setting, so a check on it
    // cannot see it off) still holds the owner's keys: it would quietly run on the memory store, take no write, and
    // health would say ok
    if (!env.VERCEL_ENV && KEYS.some((name) => env[name]))
        return { ok: false, problems: ['VERCEL_ENV: missing beside production keys (System Environment Variables)'] };
    // A preview takes writes from its own addresses only; Vercel sets both, without the scheme
    const origins = [env.VERCEL_URL, env.VERCEL_BRANCH_URL].flatMap((host) => (host ? [`https://${host}`] : []));
    return { ok: true, settings: testSettings(new MemoryStore(), origins) };
}

/** Logs what a run's settings lack: the names of the variables, never their values. */
export function logProblems(problems: readonly string[]): void {
    console.error(`Asciarium settings: ${problems.join('; ')}`);
}

let current: SettingsResult | undefined;

/** The settings of this function instance, read from its environment once. */
export function settings(): SettingsResult {
    current ??= readSettings(process.env);
    return current;
}
