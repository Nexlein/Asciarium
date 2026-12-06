// The tank's words in the page's language (docs/design.md, "Fish on the page" and "The card"): how many fish swim, the
// sentence a screen reader reads for the whole tank, one described image (docs/adr/0010-accessibility-and-motion.md),
// and a fish's date on its card.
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

/** The visitor's calendar day at this time, as midnight UTC of that date: two such days are a whole number of days
 * apart, even across a clock change. */
function calendarDay(time: number): number {
    const day = new Date(time);
    return Date.UTC(day.getFullYear(), day.getMonth(), day.getDate());
}

/** The day a fish was made, in the visitor's time zone, as digits: "2026-12-03". */
export function dateText(createdAt: string): string {
    return new Date(calendarDay(Date.parse(createdAt))).toISOString().slice(0, 10);
}

/** How many days a fish has been in the tank, by the calendar so it agrees with its date: "10 d", "10 j". 0 on the day
 * it was made, and when the visitor's clock runs behind the server's. */
export function daysText(createdAt: string, now: number, lang: Lang): string {
    const days = Math.max(0, Math.round((calendarDay(now) - calendarDay(Date.parse(createdAt))) / 86_400_000));
    return DICTIONARIES[lang].tank.days.replace('{count}', String(days));
}
