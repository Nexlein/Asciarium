// Languages and localized paths, as the portfolio has them: English at /, French at /fr/. Pure, with relative imports
// only, so the page plugin (vite-plugins/pages.ts) runs it in Node.

export type Lang = 'en' | 'fr';

export const LANGS: readonly Lang[] = ['en', 'fr'];

export const DEFAULT_LANG: Lang = 'en';

/** The same page in another language: '/' <-> '/fr/', '/404.html' <-> '/fr/404.html'; '/frozen' is English. */
export function localizedPath(path: string, lang: Lang): string {
    const base = path.replace(/^\/fr(\/|$)/, '/');
    return lang === DEFAULT_LANG ? base : `/${lang}${base}`;
}
