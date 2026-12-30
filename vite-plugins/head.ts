// What every page's <head> shares, as the portfolio has it (vite-plugins/shared-head.ts there): the icons, the
// browser bar's colour per system theme, the one inline script, and the preloads of the fonts every page shows.
import type { HtmlTagDescriptor, IndexHtmlTransformContext, Plugin } from 'vite';
import { THEME_COLORS } from '../src/ui/themes.ts';

/**
 * Runs before the first paint:
 * 1. Theme: the visitor's stored theme (any lowercase name, so a new theme never changes this script), else Daylight
 *    for a light system preference, else Midnight; CSS keys each theme on html[data-theme]. Marks html.js,
 *    html.still while the visitor holds animations paused (key 'motion-paused', src/ui/motion.ts), and
 *    html.fragment for a link to a part of the page, which plays no descent (src/styles/descent.css): WebKit matches
 *    :target only once the page is parsed, after it may have painted. Draws how high that descent starts (--high, 0 to
 *    1, the same file), as WebKit, or a slow machine, paints before the page's own script runs: changed then, the sky
 *    would jump. From the clock: Math.random is left to the tank, whose draws a test seeds.
 * 2. Language: an English page opened by a visitor who reads French goes to the French one: French as they picked it
 *    with the switch (stored), else as their browser has it. Never on French pages (a shared /fr/ link stays French),
 *    on data-static pages (the 404), or when they come from this site (storage can be blocked, and the switch must
 *    still work).
 * 3. The 404: Vercel serves the one English /404.html for every unknown address, so under /fr/ it moves on to
 *    /fr/404.html.
 *
 * The Content-Security-Policy (vercel.json) allows it by its sha256 hash: editing it means a new hash there
 * (tests/headers.test.ts prints the expected one).
 */
export const HEAD_SCRIPT = `(function () {
    var root = document.documentElement;
    var theme, chosen, still;
    try { theme = localStorage.getItem('theme'); chosen = localStorage.getItem('lang'); still = localStorage.getItem('motion-paused'); } catch (e) {}
    if (!/^[a-z-]{1,24}$/.test(theme || '')) {
        theme = window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'daylight' : 'midnight';
    }
    root.setAttribute('data-theme', theme);
    root.classList.add('js');
    root.style.setProperty('--high', (Date.now() % 100) / 100);
    if (still) root.classList.add('still');
    if (location.hash) root.classList.add('fragment');
    if (root.hasAttribute('data-static') && root.lang === 'en' && /^\\/fr(\\/|$)/.test(location.pathname)) {
        root.style.visibility = 'hidden';
        location.replace('/fr/404.html');
        return;
    }
    if (root.lang !== 'en' || root.hasAttribute('data-static')) return;
    if ((chosen || navigator.language.slice(0, 2)) !== 'fr' || document.referrer.indexOf(location.origin + '/') === 0) return;
    root.style.visibility = 'hidden';
    location.replace('/fr' + location.pathname + location.search + location.hash);
})();`;

/** The tags at the end of the head, in order: the PNG icon, for Safari before 26 (no SVG icon there), listed before
 * the SVG icon so that browsers which take the last fitting icon keep the SVG; the touch icon, the one a phone keeps
 * on its home screen (drawn by scripts/brand-images.ts); and the browser bar's colour for the system preference's
 * theme. */
const HEAD_TAGS: readonly HtmlTagDescriptor[] = [
    { tag: 'link', attrs: { rel: 'icon', href: '/favicon.png', type: 'image/png', sizes: '48x48' }, injectTo: 'head' },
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
];

/**
 * The font files every page draws its words with, from the first paint (src/styles/tokens.css): the Latin letters of
 * IBM Plex Mono in both weights and of Schibsted Grotesk. Preloaded, they load with the stylesheet, not after it.
 */
const FIRST_FONTS = [
    'ibm-plex-mono-latin-400-normal.woff2',
    'ibm-plex-mono-latin-500-normal.woff2',
    'schibsted-grotesk-latin-wght-normal.woff2'
] as const;

/** A preload of each first font, by its hashed name in the build; none on the dev server, which builds no bundle. */
function fontPreloads(bundle: IndexHtmlTransformContext['bundle']): HtmlTagDescriptor[] {
    if (!bundle) return [];
    const assets = Object.values(bundle).filter((file) => file.type === 'asset');
    return FIRST_FONTS.map((name) => {
        const font = assets.find((file) => file.names.includes(name));
        if (!font) throw new Error(`no built ${name}: did src/styles/tokens.css or Fontsource change?`);
        return {
            tag: 'link',
            attrs: { rel: 'preload', href: `/${font.fileName}`, as: 'font', type: 'font/woff2', crossorigin: true },
            injectTo: 'head'
        };
    });
}

/**
 * Every template's charset line. The head script goes right after it: a script after a stylesheet waits for it to load,
 * which would hold the French redirect back; and before it, the charset would leave the first 1024 bytes.
 */
const CHARSET = /^([ \t]*)<meta charset="UTF-8" \/>\n/m;

export function sharedHead(): Plugin {
    return {
        name: 'asciarium:head',
        transformIndexHtml(html, { bundle }) {
            if (!CHARSET.test(html)) throw new Error('a template has no <meta charset="UTF-8" /> line');
            const withScript = html.replace(
                CHARSET,
                (line, indent: string) => `${line}${indent}<script>${HEAD_SCRIPT}</script>\n`
            );
            return { html: withScript, tags: [...fontPreloads(bundle), ...HEAD_TAGS] };
        }
    };
}
