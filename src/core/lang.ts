// Languages and localized paths, as the portfolio has them: English at /, French at /fr/. Pure, with relative imports
// only, so the page plugin (vite-plugins/pages.ts) runs it in Node.

export type Lang = 'en' | 'fr';

export const LANGS: readonly Lang[] = ['en', 'fr'];

export const DEFAULT_LANG: Lang = 'en';

/** Each language's Intl locale: British English, as the approved copy ("Nemo, Ada and Bubbles", "3 December 2026"). */
export const LOCALES: Readonly<Record<Lang, string>> = { en: 'en-GB', fr: 'fr' };

/** The language a tag names, as <html lang> holds it: 'fr' is French; any other, 'fr-FR' and '' too, English. */
export function langOf(tag: string): Lang {
    return LANGS.find((lang) => lang === tag) ?? DEFAULT_LANG;
}

/** Another language's folder at the start of a path: '/fr/', or '/fr' alone. */
const FOLDER = new RegExp(`^/(${LANGS.filter((lang) => lang !== DEFAULT_LANG).join('|')})(/|$)`);

/** The same page in another language: '/' <-> '/fr/', '/404.html' <-> '/fr/404.html'; '/frozen' is English. */
export function localizedPath(path: string, lang: Lang): string {
    const base = path.replace(FOLDER, '/');
    return lang === DEFAULT_LANG ? base : `/${lang}${base}`;
}
