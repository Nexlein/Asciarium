// The production headers in vercel.json: a strict Content-Security-Policy and the security headers, and HTML that
// the policy would not break (no inline style, script or handler).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import vercel from '../vercel.json' with { type: 'json' };
import { HEAD_SCRIPT } from '../vite-plugins/head.ts';

const ROOT = resolve(import.meta.dirname, '..');

const siteHeaders = Object.fromEntries(
    vercel.headers.find((rule) => rule.source === '/(.*)')!.headers.map((h) => [h.key, h.value])
);

const csp = Object.fromEntries(
    (siteHeaders['Content-Security-Policy'] ?? '').split(';').map((directive) => {
        const [name, ...values] = directive.trim().split(/\s+/);
        return [name, values];
    })
);

/** A script's CSP source: its sha256, in base64. */
async function sha256(text: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return `'sha256-${btoa(String.fromCodePoint(...new Uint8Array(digest)))}'`;
}

describe('Content-Security-Policy', () => {
    it('allows scripts and styles from our own files, and inline only the head script, by its hash', async () => {
        // Editing vite-plugins/head.ts changes the hash: this prints the one to put in vercel.json
        expect(csp['script-src']).toEqual(["'self'", await sha256(HEAD_SCRIPT)]);
        expect(csp['style-src']).toEqual(["'self'"]);
    });

    it('never allows unsafe-inline or unsafe-eval', () => {
        expect(siteHeaders['Content-Security-Policy']).not.toMatch(/unsafe-(inline|eval)/);
    });

    it('locks every fetch to our own origin', () => {
        for (const directive of ['default-src', 'img-src', 'font-src', 'connect-src']) {
            expect(csp[directive], directive).toEqual(["'self'"]);
        }
        expect(csp['object-src']).toEqual(["'none'"]);
        expect(csp['frame-src']).toEqual(["'none'"]);
        expect(csp['frame-ancestors']).toEqual(["'none'"]); // nothing frames the site, not even itself
        expect(csp['base-uri']).toEqual(["'self'"]);
        expect(csp['form-action']).toEqual(["'self'"]);
    });

    it('upgrades any http request to https', () => {
        expect(csp).toHaveProperty('upgrade-insecure-requests');
    });

    it('turns string-to-HTML sinks off (Trusted Types, no policy): no fish name can ever become markup', () => {
        expect(csp['require-trusted-types-for']).toEqual(["'script'"]);
        expect(csp['trusted-types']).toEqual(["'none'"]);
    });
});

describe('security headers', () => {
    it.each([
        ['X-Content-Type-Options', 'nosniff'],
        ['X-Frame-Options', 'DENY'],
        ['Referrer-Policy', 'strict-origin-when-cross-origin'],
        ['Cross-Origin-Opener-Policy', 'same-origin']
    ])('sends %s: %s', (key, value) => {
        expect(siteHeaders[key]).toBe(value);
    });
});

describe('Permissions-Policy', () => {
    it('turns off every powerful feature the page never uses', () => {
        const off = (siteHeaders['Permissions-Policy'] ?? '').split(', ');
        for (const feature of ['camera', 'microphone', 'geolocation', 'payment', 'usb', 'browsing-topics']) {
            expect(off, feature).toContain(`${feature}=()`);
        }
    });
});

describe('API responses', () => {
    const api = vercel.headers.find((rule) => rule.source === '/api/(.*)');

    it('are never cached unless a function says otherwise, and never read by another site', () => {
        expect(api?.headers).toContainEqual({ key: 'Cache-Control', value: 'no-store' });
        expect(api?.headers).toContainEqual({ key: 'Cross-Origin-Resource-Policy', value: 'same-origin' });
    });
});

describe('vercel.json', () => {
    it('runs the functions in Frankfurt, next to the database (docs/adr/0002)', () => {
        expect(vercel.regions).toEqual(['fra1']);
    });

    it('moves asciarium.vercel.app for good to the domain, every path kept, and /fr to /fr/', () => {
        expect(vercel.redirects).toEqual([
            {
                source: '/:path(.*)',
                has: [{ type: 'host', value: 'asciarium\\.vercel\\.app' }],
                destination: 'https://asciarium.nexlein.dev/:path',
                permanent: true
            },
            // One address for the French page: without it /fr would be the 404, moved on to /fr/404.html
            { source: '/fr', destination: '/fr/', permanent: true }
        ]);
    });

    it('caches the hashed build assets for good', () => {
        const assets = vercel.headers.find((rule) => rule.source === '/assets/(.*)');
        expect(assets?.headers).toContainEqual({ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' });
    });

    it('caches the share previews for a day, as their names carry no hash', () => {
        const pictures = vercel.headers.find((rule) => rule.source === '/og-image(.*)\\.png');
        expect(pictures?.headers).toContainEqual({
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800'
        });
    });

    // They seldom change: a week, so a visitor back within it asks for none again. The stylesheet names each cursor by
    // its file's hash (src/styles/cursors.css), so a new one shows at once; an icon waits the week.
    // stale-while-revalidate reaches Vercel's CDN only, which takes it for itself when Cache-Control is the only cache
    // header (ADR 0059)
    it.each(['/cursors/(.*)', '/(favicon\\.svg|favicon\\.png|apple-touch-icon\\.png)'])(
        'caches %s for a week',
        (source) => {
            const rule = vercel.headers.find((r) => r.source === source);
            expect(rule?.headers).toContainEqual({
                key: 'Cache-Control',
                value: 'public, max-age=604800, stale-while-revalidate=2592000'
            });
        }
    );

    it('names every icon file of public/ in the icons rule', () => {
        const icons = vercel.headers.find((rule) => rule.source.startsWith('/(favicon'))?.source ?? '';
        for (const file of readdirSync(resolve(ROOT, 'public')).filter((name) => /icon/.test(name)))
            expect(new RegExp(`^${icons}$`).test(`/${file}`), file).toBe(true);
    });

    it('serves security.txt as plain text', () => {
        const rule = vercel.headers.find((r) => r.source === '/.well-known/security.txt');
        expect(rule?.headers).toContainEqual({ key: 'Content-Type', value: 'text/plain; charset=utf-8' });
    });

    it('has a security.txt (RFC 9116) with a contact and an expiry still ahead', () => {
        const text = readFileSync(resolve(ROOT, 'public/.well-known/security.txt'), 'utf8');
        expect(text).toMatch(/^Contact: https:\/\/\S+$/m);
        const expires = /^Expires: (\S+)$/m.exec(text)?.[1];
        expect(Date.parse(expires ?? '')).toBeGreaterThan(Date.now());
    });
});

describe('HTML pages', () => {
    const pages = execFileSync('git', ['ls-files', '*.html'], { cwd: ROOT, encoding: 'utf8' })
        .split('\n')
        .filter((file) => file && existsSync(resolve(ROOT, file)));

    it('finds the pages', () => {
        expect(pages).toContain('index.html');
    });

    it.each(pages)('%s has no inline style attributes or inline scripts (CSP blocks them)', (file) => {
        const html = readFileSync(resolve(ROOT, file), 'utf8');
        expect(html).not.toMatch(/\sstyle="/);
        expect(html).not.toMatch(/<style[\s>]/);
        expect(html).not.toMatch(/<script(?![^>]*\ssrc=)[^>]*>/);
        expect(html).not.toMatch(/\son[a-z]+="/); // inline event handlers
    });
});
