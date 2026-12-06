// The tank's words in the page's language (docs/design.md, "Fish on the page"): how many fish swim, and the sentence
// a screen reader reads for the whole tank, one described image (docs/adr/0010-accessibility-and-motion.md).
import type { Lang } from '../core/lang.ts';
import { DICTIONARIES } from '../i18n/dictionaries.ts';

/** How many names the described image gives: past this, "among them" the first ones. */
const NAMED = 3;

/** "24 fish", "1 fish", or the empty tank's line. */
export function countText(count: number, lang: Lang): string {
    const words = DICTIONARIES[lang].tank;
    if (count === 0) return words.empty;
    return count === 1 ? words.countOne : words.countOther.replace('{count}', String(count));
}

/** The line shown, and read, when the list cannot be had. */
export function loadErrorText(lang: Lang): string {
    return DICTIONARIES[lang].tank.error;
}

/** The described image: every name up to three, else "among them" the first three. `names` in the cast's order: the
 * visitor's fish, the newest, then the others. */
export function describedText(names: readonly string[], lang: Lang): string {
    const words = DICTIONARIES[lang].tank;
    if (names.length === 0) return words.empty;
    // British English: no comma before "and", as the approved copy
    const list = new Intl.ListFormat(lang === 'en' ? 'en-GB' : 'fr', { type: 'conjunction' });
    const template =
        names.length === 1 ? words.describedOne : names.length <= NAMED ? words.describedFew : words.describedMany;
    return template.replace('{count}', String(names.length)).replace('{names}', list.format(names.slice(0, NAMED)));
}
