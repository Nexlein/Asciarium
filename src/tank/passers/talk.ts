// What a creature that passes by says, and when (docs/adr/0077-passers-by.md): once or twice as it goes, or nothing at
// all; an answer to a press, now and then. Pure: no page.
import { PHRASES } from '../../i18n/phrases.ts';
import type { Phrase } from '../../i18n/phrases.ts';
import { drawOne, drawWeighted, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import type { Box } from '../world/sim.ts';
import type { Kind } from './habits.ts';
import { clamp } from '../world/geometry.ts';

const TALK = {
    /** How often it speaks so many times of itself. */
    times: [
        { weight: 0.28, count: 0 },
        { weight: 0.5, count: 1 },
        { weight: 0.22, count: 2 }
    ],
    /** Seconds in sight before it speaks, and before it does again. */
    first: [1.5, 9],
    again: [9, 24],
    /** Seconds a line shows: so many, more for each character, and how much longer some leave it. */
    shows: { least: 1.8, more: 0.06, times: [1, 1.5] },
    /** How often it answers a press; how often a line is its kind's own, not one for all. */
    answers: 0.55,
    /** Seconds an answer waits for room to be said, then it is left unsaid. */
    late: 1.5,
    own: 0.62
} as const;

/** Draws lines, none again until all it may say have been. */
export interface PhraseBook {
    of(kind: Kind | 'touched'): Phrase;
}

export function openPhraseBook(random: Random): PhraseBook {
    const said = new Set<Phrase>();
    return {
        of(kind) {
            const from: readonly Phrase[] = kind !== 'touched' && random() > TALK.own ? PHRASES.any : PHRASES[kind];
            const fresh = from.filter((phrase) => !said.has(phrase));
            if (fresh.length === 0) for (const phrase of from) said.delete(phrase);
            const phrase = drawOne(random, fresh.length > 0 ? fresh : from)!;
            said.add(phrase);
            return phrase;
        }
    };
}

export interface Talk {
    /** What it says now, if anything, this many seconds on; it waits to speak while it may not. */
    step(seconds: number, mayStart: boolean): Phrase | undefined;
    /** The visitor touched it. */
    answer(): void;
}

/** A creature of this kind, which may speak as it goes. */
export function startTalk(kind: Kind, random: Random, book: PhraseBook): Talk {
    let { count } = drawWeighted<{ weight: number; count: number }>(random, TALK.times);
    let wait = within(random, TALK.first);
    let saying: { phrase: Phrase; left: number } | undefined;
    let next: { phrase: Phrase; left: number } | undefined;
    const say = (phrase: Phrase) => {
        const { least, more, times } = TALK.shows;
        const long = Math.max(...Object.values(phrase).map((text) => text.length));
        saying = { phrase, left: (least + more * long) * within(random, times) };
        return phrase;
    };
    return {
        step(seconds, mayStart) {
            if (saying) {
                saying.left -= seconds;
                if (saying.left <= 0) {
                    saying = undefined;
                    wait = within(random, TALK.again);
                }
                return saying?.phrase;
            }
            if (next) {
                const { phrase } = next;
                next.left -= seconds;
                if (mayStart || next.left <= 0) next = undefined;
                return mayStart ? say(phrase) : undefined;
            }
            if (!mayStart) return undefined;
            wait -= seconds;
            if (count === 0 || wait > 0) return undefined;
            count--;
            return say(book.of(kind));
        },
        answer() {
            if (random() >= TALK.answers) return;
            next = { phrase: book.of('touched'), left: TALK.late };
            saying = undefined;
        }
    };
}

/** How far a line stands off its creature, off the tank's walls and off the words, in pixels. */
const OFF = 10;

/** Where a line stands, from its top left corner; how far along it its creature is; over it, or under it. */
export interface Spot {
    left: number;
    top: number;
    along: number;
    isUnder: boolean;
}

/** Where a line of this size stands: over a creature whose middle is `at` and which reaches so far up and down, or
 * else under it, the side it was on tried first; inside this water, clear of the words. Undefined where it would be
 * neither. */
export function spotFor(
    { width, height }: { width: number; height: number },
    at: { x: number; y: number },
    reach: { up: number; down: number },
    water: Box,
    words?: Box,
    wasUnder = false
): Spot | undefined {
    const [right, foot] = [water.left + water.width, water.top + water.height];
    const left = clamp(at.x - width / 2, water.left + OFF, right - OFF - width);
    for (const isUnder of [wasUnder, !wasUnder]) {
        const top = isUnder ? at.y + reach.down + OFF : at.y - reach.up - OFF - height;
        if (top < water.top || top + height > foot) continue;
        const isClear =
            !words ||
            left > words.left + words.width + OFF ||
            left + width < words.left - OFF ||
            top > words.top + words.height + OFF ||
            top + height < words.top - OFF;
        if (isClear) return { left, top, along: clamp(at.x - left, 0, width), isUnder };
    }
    return undefined;
}
