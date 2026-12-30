// The head plugin's tags, and the inline head script run as a page would run it, on a made-up document: the theme,
// html.js, html.still and html.fragment before the first paint, the French redirect, and the 404's move to
// /fr/404.html. The portfolio's own (src/pages/head-script.test.ts there), without a DOM library: the script touches
// only what is faked here.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HtmlTagDescriptor, IndexHtmlTransformContext } from 'vite';
import { THEME_COLORS } from '../src/ui/themes.ts';
import { HEAD_SCRIPT, sharedHead } from './head.ts';
import { PAGES } from './pages.ts';

interface Page {
    path: string;
    lang?: string;
    staticPage?: boolean;
    search?: string;
    hash?: string;
    referrer?: string;
}

/** The page's <html>, as far as the script reads and writes it. */
function fakeRoot(lang: string, staticPage: boolean) {
    const attributes = new Map<string, string>(staticPage ? [['data-static', '']] : []);
    const classes = new Set<string>();
    const drawn = new Map<string, number>();
    return {
        lang,
        style: { visibility: '', setProperty: (name: string, value: number) => drawn.set(name, value) },
        drawn,
        classes,
        attributes,
        hasAttribute: (name: string) => attributes.has(name),
        setAttribute: (name: string, value: string) => attributes.set(name, value),
        classList: { add: (name: string) => classes.add(name) }
    };
}

/** Runs the script on a page, and reports what it did to <html> and where it sent the visitor. */
function run({ path, lang = 'en', staticPage = false, search = '', hash = '', referrer = '' }: Page) {
    const root = fakeRoot(lang, staticPage);
    const replace = vi.fn();
    vi.stubGlobal('document', { documentElement: root, referrer });
    vi.stubGlobal('location', { origin: 'https://site.test', pathname: path, search, hash, replace });
    new Function(HEAD_SCRIPT)(); // oxlint-disable-line typescript/no-implied-eval -- runs it as the page would
    return {
        replace,
        hidden: root.style.visibility === 'hidden',
        theme: root.attributes.get('data-theme'),
        js: root.classes.has('js'),
        still: root.classes.has('still'),
        fragment: root.classes.has('fragment'),
        high: root.drawn.get('--high')!
    };
}

/** The visitor's stored choices, and whether their system prefers light. `null`: the browser blocks storage. */
function visitor(stored: Record<string, string> | null, light = false) {
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => {
            if (!stored) throw new DOMException('denied', 'SecurityError');
            return stored[key] ?? null;
        }
    });
    const matchMedia = () => ({ matches: light });
    vi.stubGlobal('matchMedia', matchMedia);
    vi.stubGlobal('window', { matchMedia });
}

const browser = (language: string) => vi.stubGlobal('navigator', { language });

/** The tag that preloads a built font file. */
const preload = (file: string) => ({
    tag: 'link',
    attrs: { rel: 'preload', href: `/assets/${file}`, as: 'font', type: 'font/woff2', crossorigin: true },
    injectTo: 'head'
});

beforeEach(() => {
    browser('en-US');
    visitor({});
});
afterEach(() => {
    vi.unstubAllGlobals();
});

describe('the shared head of every page', () => {
    const hook = sharedHead().transformIndexHtml as (
        html: string,
        ctx: IndexHtmlTransformContext
    ) => { html: string; tags: HtmlTagDescriptor[] };
    /** The page as the dev server serves it, or, with a bundle, as the build writes it. */
    const transform = (html: string, bundle?: IndexHtmlTransformContext['bundle']) =>
        hook(html, { path: '/', filename: 'index.html', bundle });

    const CHARSET = '<meta charset="UTF-8" />';
    const STYLESHEET = '<link rel="stylesheet" href="/a.css" />';

    it('puts the script right after the charset, before any stylesheet can hold it back', () => {
        const html = `<head>\n    ${CHARSET}\n    ${STYLESHEET}\n</head>\n`;
        expect(transform(html).html).toBe(
            `<head>\n    ${CHARSET}\n    <script>${HEAD_SCRIPT}</script>\n    ${STYLESHEET}\n</head>\n`
        );
        expect(() => transform('<head></head>')).toThrow(`no ${CHARSET} line`);
    });

    it.each(PAGES.map(({ template }) => template))('%s keeps its charset in the first 1024 bytes', (template) => {
        const html = readFileSync(resolve(import.meta.dirname, '..', template), 'utf8');
        expect(html).toContain(CHARSET);
        expect(html.indexOf(CHARSET) + CHARSET.length).toBeLessThan(1024);
    });

    it('ends the head with the icons and the browser bar colour of each system theme', () => {
        expect(transform('<meta charset="UTF-8" />\n').tags).toEqual([
            {
                tag: 'link',
                attrs: { rel: 'icon', href: '/favicon.png', type: 'image/png', sizes: '48x48' },
                injectTo: 'head'
            },
            { tag: 'link', attrs: { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' }, injectTo: 'head' },
            { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }, injectTo: 'head' },
            {
                tag: 'meta',
                attrs: { name: 'theme-color', content: THEME_COLORS.midnight, media: '(prefers-color-scheme: dark)' },
                injectTo: 'head'
            },
            {
                tag: 'meta',
                attrs: { name: 'theme-color', content: THEME_COLORS.daylight, media: '(prefers-color-scheme: light)' },
                injectTo: 'head'
            }
        ]);
    });

    it('preloads the Latin font files every page shows, by their built names, before those', () => {
        const files = [
            ['ibm-plex-mono-latin-400-normal-A1.woff2', 'ibm-plex-mono-latin-400-normal.woff2'],
            ['ibm-plex-mono-latin-ext-400-normal-C3.woff2', 'ibm-plex-mono-latin-ext-400-normal.woff2'],
            ['ibm-plex-mono-latin-500-normal-D4.woff2', 'ibm-plex-mono-latin-500-normal.woff2'],
            ['schibsted-grotesk-latin-wght-normal-E5.woff2', 'schibsted-grotesk-latin-wght-normal.woff2'],
            ['schibsted-grotesk-latin-ext-wght-normal-F6.woff2', 'schibsted-grotesk-latin-ext-wght-normal.woff2']
        ];
        const bundle = Object.fromEntries(
            files.map(([file, name]) => [
                `assets/${file}`,
                { type: 'asset', fileName: `assets/${file}`, names: [name] }
            ])
        ) as unknown as IndexHtmlTransformContext['bundle'];
        expect(transform(`${CHARSET}\n`, bundle).tags).toEqual([
            preload('ibm-plex-mono-latin-400-normal-A1.woff2'),
            preload('ibm-plex-mono-latin-500-normal-D4.woff2'),
            preload('schibsted-grotesk-latin-wght-normal-E5.woff2'),
            ...transform(`${CHARSET}\n`).tags
        ]);
    });

    it('fails the build when a font to preload is not in it', () => {
        expect(() => transform(`${CHARSET}\n`, {})).toThrow('no built ibm-plex-mono-latin-400-normal.woff2');
    });

    it('marks html.js', () => {
        expect(run({ path: '/' }).js).toBe(true);
    });

    it('applies the stored theme, any lowercase name, so a new theme never changes the hash', () => {
        visitor({ theme: 'daylight' });
        expect(run({ path: '/' }).theme).toBe('daylight');
        visitor({ theme: 'deep-sea' });
        expect(run({ path: '/' }).theme).toBe('deep-sea');
    });

    it('ignores a stored theme that is no theme name, and follows the system', () => {
        visitor({ theme: 'Bad Value!' }, true);
        expect(run({ path: '/' }).theme).toBe('daylight');
        visitor({ theme: 'Bad Value!' }, false);
        expect(run({ path: '/' }).theme).toBe('midnight');
        visitor({}, true);
        expect(run({ path: '/' }).theme).toBe('daylight');
    });

    it('marks html.still when the visitor paused animations, and only then', () => {
        expect(run({ path: '/' }).still).toBe(false);
        visitor({ 'motion-paused': '1' }); // src/ui/motion.ts PAUSE_KEY; the browser tests prove the two agree
        expect(run({ path: '/' }).still).toBe(true);
    });

    it('marks html.fragment for a link to a part of the page, and only then', () => {
        expect(run({ path: '/' }).fragment).toBe(false);
        expect(run({ path: '/', hash: '#tank' }).fragment).toBe(true);
    });

    it('draws how high the descent starts, from 0 to 1, by the clock: Math.random is left to the tank', () => {
        const random = vi.spyOn(Math, 'random');
        const clock = vi.spyOn(Date, 'now');
        const highs = [1000, 1370, 1999].map((ms) => {
            clock.mockReturnValue(ms);
            return run({ path: '/' }).high;
        });
        expect(highs).toEqual([0, 0.7, 0.99]);
        expect(random).not.toHaveBeenCalled();
        vi.restoreAllMocks();
    });

    it('still works when the browser blocks storage', () => {
        visitor(null, true);
        const page = run({ path: '/' });
        expect(page.theme).toBe('daylight');
        expect(page.js).toBe(true);
        expect(page.still).toBe(false);
    });
});

describe('the French redirect', () => {
    it('sends a French browser on its first visit to the same address in French, hidden until it goes', () => {
        browser('fr-FR');
        const { replace, hidden } = run({ path: '/', search: '?a=1', hash: '#x' });
        expect(replace).toHaveBeenCalledWith('/fr/?a=1#x');
        expect(hidden).toBe(true);
    });

    it('leaves other browsers on the English page', () => {
        for (const language of ['en-GB', 'de-DE', 'fy-NL']) {
            browser(language);
            expect(run({ path: '/' }).replace, language).not.toHaveBeenCalled();
        }
    });

    it('leaves a French browser alone once English was picked with the switch', () => {
        browser('fr-FR');
        visitor({ lang: 'en' });
        expect(run({ path: '/' }).replace).not.toHaveBeenCalled();
    });

    it('sends any browser to the French page once French was picked, and still lets it reach the English one', () => {
        for (const language of ['en-US', 'fr-FR']) {
            browser(language);
            visitor({ lang: 'fr' });
            expect(run({ path: '/', search: '?a=1' }).replace, language).toHaveBeenCalledWith('/fr/?a=1');
            expect(run({ path: '/', referrer: 'https://site.test/fr/' }).replace, language).not.toHaveBeenCalled();
        }
    });

    it('lets a French browser reach the English page from the site, even with storage blocked', () => {
        browser('fr-FR');
        visitor(null);
        expect(run({ path: '/', referrer: 'https://site.test/fr/' }).replace).not.toHaveBeenCalled();
        expect(run({ path: '/', referrer: 'https://site.test.evil.example/' }).replace).toHaveBeenCalled();
    });

    it('never moves a French page: a shared /fr/ link stays French', () => {
        browser('en-US');
        expect(run({ path: '/fr/', lang: 'fr' }).replace).not.toHaveBeenCalled();
    });
});

describe('the head script on the 404 page', () => {
    it('moves an unknown /fr/ address to the French 404 page, without showing the English one first', () => {
        for (const path of ['/fr/nope', '/fr/a/b/c', '/fr']) {
            const { replace, hidden } = run({ path, staticPage: true });
            expect(replace, path).toHaveBeenCalledWith('/fr/404.html');
            expect(hidden, path).toBe(true);
        }
    });

    it('leaves an unknown English address on the English 404 page, a French browser too', () => {
        browser('fr-FR');
        for (const path of ['/nope', '/404.html', '/frozen', '/france/x']) {
            expect(run({ path, staticPage: true }).replace, path).not.toHaveBeenCalled();
        }
    });

    it('does not loop: the French 404 page itself stays put', () => {
        expect(run({ path: '/fr/404.html', lang: 'fr', staticPage: true }).replace).not.toHaveBeenCalled();
    });
});
