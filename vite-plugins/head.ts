// What every page's <head> shares, as the portfolio has it (vite-plugins/shared-head.ts there): the icon, the
// browser bar's colour per system theme, and the one inline script.
import type { HtmlTagDescriptor, Plugin } from 'vite';
import { THEME_COLORS } from '../src/ui/themes.ts';

/**
 * Runs before the first paint:
 * 1. Theme: the visitor's stored theme (any lowercase name, so a new theme never changes this script), else Daylight
 *    for a light system preference, else Midnight; CSS keys each theme on html[data-theme]. Marks html.js, and
 *    html.still while the visitor holds animations paused (key 'motion-paused', src/ui/motion.ts).
 * 2. Language: a first visit from a French browser to an English page goes to the French one. Never on French pages
 *    (a shared /fr/ link stays French), on data-static pages (the 404), once the visitor picked a language with the
 *    switch (stored), or when they come from this site (storage can be blocked, and the switch must still work).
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
    if (still) root.classList.add('still');
    if (root.hasAttribute('data-static') && root.lang === 'en' && /^\\/fr(\\/|$)/.test(location.pathname)) {
        root.style.visibility = 'hidden';
        location.replace('/fr/404.html');
        return;
    }
    if (root.lang !== 'en' || root.hasAttribute('data-static')) return;
    if (chosen || navigator.language.slice(0, 2) !== 'fr' || document.referrer.indexOf(location.origin + '/') === 0) return;
    root.style.visibility = 'hidden';
    location.replace('/fr' + location.pathname + location.search + location.hash);
})();`;

/** The tags, in order: the browser bar takes the colour of the theme the system preference picks. */
const HEAD_TAGS: readonly HtmlTagDescriptor[] = [
    { tag: 'link', attrs: { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' }, injectTo: 'head' },
    {
        tag: 'meta',
        attrs: { name: 'theme-color', content: THEME_COLORS.midnight, media: '(prefers-color-scheme: dark)' },
        injectTo: 'head'
    },
    {
        tag: 'meta',
        attrs: { name: 'theme-color', content: THEME_COLORS.daylight, media: '(prefers-color-scheme: light)' },
        injectTo: 'head'
    },
    { tag: 'script', children: HEAD_SCRIPT, injectTo: 'head' }
];

export function sharedHead(): Plugin {
    return {
        name: 'asciarium:head',
        transformIndexHtml: () => [...HEAD_TAGS]
    };
}
