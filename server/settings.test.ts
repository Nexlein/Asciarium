import { describe, expect, it } from 'vitest';
import { readSettings } from './settings.ts';
import { MemoryStore } from './store/memory.ts';
import { RedisStore } from './store/redis.ts';

const key = (byte: number) => Buffer.alloc(32, byte).toString('base64');
const production = {
    VERCEL_ENV: 'production',
    KV_REST_API_URL: 'https://example.upstash.io',
    KV_REST_API_TOKEN: 'token',
    ASCIARIUM_COOKIE_KEY: key(1),
    ASCIARIUM_FORM_KEY: key(2),
    ASCIARIUM_IP_KEY: key(3)
};

describe('readSettings, production', () => {
    it('runs on Upstash with the three keys, the domain as the only origin and the __Host- cookie', () => {
        const result = readSettings(production);
        if (!result.ok) throw new Error(result.problems.join(', '));
        expect(result.settings.store).toBeInstanceOf(RedisStore);
        expect(result.settings.origins).toEqual(['https://asciarium.nexlein.dev']);
        expect(result.settings.cookie).toEqual({ name: '__Host-fish', secure: true, key: Buffer.alloc(32, 1) });
        expect(result.settings.formKey).toEqual(Buffer.alloc(32, 2));
        expect(result.settings.ipKey).toEqual(Buffer.alloc(32, 3));
    });

    it('takes the previous cookie key while it rotates', () => {
        const result = readSettings({ ...production, ASCIARIUM_COOKIE_KEY_PREVIOUS: key(9) });
        expect(result.ok && result.settings.cookie.previousKey).toEqual(Buffer.alloc(32, 9));
    });

    it.each([
        ['KV_REST_API_URL', undefined],
        ['KV_REST_API_URL', 'http://example.upstash.io'],
        ['KV_REST_API_URL', 'https://example.upstash.io/path'],
        ['KV_REST_API_TOKEN', ''],
        ['ASCIARIUM_COOKIE_KEY', undefined],
        ['ASCIARIUM_FORM_KEY', Buffer.alloc(31, 2).toString('base64')],
        ['ASCIARIUM_IP_KEY', 'not base64!'],
        ['ASCIARIUM_COOKIE_KEY_PREVIOUS', 'short']
    ])('refuses to run with %s = %s, naming the variable and never its value', (name, value) => {
        const result = readSettings({ ...production, [name]: value });
        expect(result.ok).toBe(false);
        if (result.ok) return;
        expect(result.problems).toHaveLength(1);
        expect(result.problems[0]).toMatch(new RegExp(`^${name}: `));
        if (value) expect(result.problems[0]).not.toContain(value);
    });

    it.each([['ASCIARIUM_COOKIE_KEY'], ['ASCIARIUM_FORM_KEY'], ['ASCIARIUM_IP_KEY']])(
        'refuses to run with %s as the only key set, naming the other two',
        (only) => {
            const keys = ['ASCIARIUM_COOKIE_KEY', 'ASCIARIUM_FORM_KEY', 'ASCIARIUM_IP_KEY'];
            const env = {
                ...production,
                ...Object.fromEntries(keys.filter((name) => name !== only).map((name) => [name, undefined]))
            };
            const result = readSettings(env);
            expect(result.ok).toBe(false);
            expect(result.ok ? [] : result.problems.map((problem) => problem.split(':')[0])).toEqual(
                keys.filter((name) => name !== only)
            );
        }
    );

    it('lists every problem at once', () => {
        const result = readSettings({ VERCEL_ENV: 'production' });
        expect(result.ok ? [] : result.problems).toHaveLength(5);
    });
});

describe('readSettings, everywhere else', () => {
    it.each([['preview'], ['development'], [undefined]])(
        'VERCEL_ENV=%s: the memory store and fixed keys, even with production variables',
        (environment) => {
            const result = readSettings({ ...production, VERCEL_ENV: environment });
            if (!result.ok) throw new Error('expected settings');
            expect(result.settings.store).toBeInstanceOf(MemoryStore);
            expect(result.settings.cookie.key).not.toEqual(Buffer.alloc(32, 1));
            expect(result.settings.formKey).not.toEqual(Buffer.alloc(32, 2));
            expect(result.settings.ipKey).not.toEqual(Buffer.alloc(32, 3));
        }
    );

    it('refuses to run on Vercel without VERCEL_ENV: production would quietly lose its store', () => {
        expect(readSettings({ ...production, VERCEL_ENV: undefined, VERCEL: '1' })).toEqual({
            ok: false,
            problems: ['VERCEL_ENV: missing on Vercel']
        });
    });

    it("takes writes from the preview's own addresses only", () => {
        const result = readSettings({
            VERCEL_ENV: 'preview',
            VERCEL_URL: 'asciarium-abc123.vercel.app',
            VERCEL_BRANCH_URL: 'asciarium-git-feat-x.vercel.app'
        });
        expect(result.ok && result.settings.origins).toEqual([
            'https://asciarium-abc123.vercel.app',
            'https://asciarium-git-feat-x.vercel.app'
        ]);
    });

    it('takes no write at all when no address is known', () => {
        const result = readSettings({});
        expect(result.ok && result.settings.origins).toEqual([]);
    });
});
