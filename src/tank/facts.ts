// A fish's facts, as its card (card.ts) and its row in the list of fish (list.ts) show them: its line of characters,
// its name and number, the day it was made, its days in the tank, and its marks and states. Built with textContent;
// each lays the pieces out its own way, and words them its own way (Form).
import type { Lang } from '../core/lang.ts';
import type { Member } from './cast.ts';
import { paint } from './render.ts';
import { dateText, daysText, longDateText, longDaysText, marksText, numberText, statesText } from './words.ts';

/** A span with a class and its text: a piece of a card or of a row of the list. */
export function piece(className: string, text = ''): HTMLElement {
    const element = document.createElement('span');
    element.className = className;
    element.textContent = text;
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
    /** Its marks as pills, then its states as quieter ones (words.ts: marksText, statesText). */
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
        name: piece(`${prefix}-name`, fish.name),
        number: piece(`${prefix}-number`, numberText(fish.number, lang)),
        date: piece(`${prefix}-date`, long ? longDateText(fish.createdAt, lang) : dateText(fish.createdAt)),
        days: piece(`${prefix}-days`, (long ? longDaysText : daysText)(fish.createdAt, now, lang)),
        marks: [
            ...marksText(member, lang).map((mark) => piece('mark', mark)),
            ...statesText(member, lang).map((state) => piece('mark mark-quiet', state))
        ]
    };
}
