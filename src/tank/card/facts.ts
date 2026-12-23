// A fish's facts, as its card (card.ts) and its row in the list of fish or a search's results (list.ts, search.ts) show
// them: its line of characters, its name and number, the day it was made, its days in the tank, and its marks and
// states. Built with textContent; each lays the pieces out its own way, and words them its own way (Form).
import { isOwners } from '../../../shared/owner.ts';
import type { Lang } from '../../core/lang.ts';
import type { Member } from '../world/cast.ts';
import { paint } from '../draw/render.ts';
import {
    dateText,
    daysText,
    longDateText,
    longDaysText,
    marksText,
    numberText,
    ownerText,
    statesText
} from '../words.ts';

/** A span with a class and its text: a piece of a card or of a row of the list. */
export function piece(className: string, text = ''): HTMLElement {
    const element = document.createElement('span');
    element.className = className;
    element.textContent = text;
    return element;
}

/** A piece that a browser's translation of the page leaves as it is: a name or an address a visitor chose. */
export function keptPiece(className: string, text: string): HTMLElement {
    const element = piece(className, text);
    element.translate = false;
    return element;
}

/** How a fish's date and days read: short on its card, "2026-12-03" and "3 d"; long in the list, "3 December 2026" and
 * "3 days in the tank", the words its row is read aloud with (words.ts: spokenText). */
export type Form = 'short' | 'long';

export interface Facts {
    line: HTMLElement;
    name: HTMLElement;
    number: HTMLElement;
    date: HTMLElement;
    days: HTMLElement;
    /** The owner's tag, its marks as pills, then its states as quieter ones (words.ts: ownerText, marksText,
     * statesText). */
    marks: HTMLElement[];
}

/** This fish's facts, its days counted up to `now`, its date and days in this form. Each piece is classed after
 * `prefix`: `-fish`, `-name`, `-number`, `-date` and `-days` (`card-name` on a card, `fish-row-name` in the list); the
 * marks are `mark` pills. */
export function facts(member: Member, now: number, lang: Lang, prefix: string, form: Form): Facts {
    const long = form === 'long';
    const { fish } = member;
    const line = piece(`${prefix}-fish`);
    paint(line, fish, 'right');
    return {
        line,
        name: keptPiece(`${prefix}-name`, fish.name),
        number: piece(`${prefix}-number`, numberText(fish.number, lang)),
        date: piece(`${prefix}-date`, long ? longDateText(fish.createdAt, lang) : dateText(fish.createdAt)),
        days: piece(`${prefix}-days`, (long ? longDaysText : daysText)(fish.createdAt, now, lang)),
        marks: [
            ...(isOwners(fish) ? [piece('mark mark-owner', ownerText(lang))] : []),
            ...marksText(member, lang).map((mark) => piece('mark', mark)),
            ...statesText(member, lang).map((state) => piece('mark mark-quiet', state))
        ]
    };
}

/** These pieces with a space between each, as markup written by hand has: never seen, since grid and flex items drop
 * it, but the row's text keeps its words apart for whatever reads it whole, a copy or a label-in-name check. */
function spaced(pieces: readonly HTMLElement[]): (HTMLElement | string)[] {
    return pieces.flatMap((part, at) => (at === 0 ? [part] : [' ', part]));
}

/** A fish's row, in the list of fish and in a search's results: the fish, its name and number, then its date, days and
 * marks. The fish drawn in characters is a picture, not words: the row's text is the words it is read with (words.ts:
 * spokenText). */
export function rowPieces(member: Member, now: number, lang: Lang): (HTMLElement | string)[] {
    const { line, name, number, date, days, marks } = facts(member, now, lang, 'fish-row', 'long');
    line.setAttribute('aria-hidden', 'true');
    const meta = piece('fish-row-meta');
    meta.append(...spaced([date, days, ...marks]));
    return spaced([line, name, number, meta]);
}
