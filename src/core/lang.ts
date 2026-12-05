// Languages and localized paths, as the portfolio has them: English at /, French at /fr/. Pure, with relative imports
// only, so the page plugin (vite-plugins/pages.ts) runs it in Node and the page in the browser.

export type Lang = 'en' | 'fr';

export const LANGS: readonly Lang[] = ['en', 'fr'];

export const DEFAULT_LANG: Lang = 'en';

/** The site's address, for canonical and alternate links. */
export const SITE = 'https://asciarium.nexlein.dev';

/** Language of a URL path: '/fr' and '/fr/...' are French, everything else English. */
export function langOfPath(path: string): Lang {
    return path === '/fr' || path.startsWith('/fr/') ? 'fr' : 'en';
}

/** The same page in another language: '/' <-> '/fr/', '/404.html' <-> '/fr/404.html'. */
export function localizedPath(path: string, lang: Lang): string {
    const base = langOfPath(path) === 'fr' ? path.replace(/^\/fr(\/|$)/, '/') : path;
    return lang === DEFAULT_LANG ? base : `/${lang}${base}`;
}
