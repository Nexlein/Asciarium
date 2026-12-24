// What a creature that passes by says, when, and where it stands (src/tank/passers/talk.ts, src/i18n/phrases.ts).
import { describe, expect, it } from 'vitest';
import { PHRASES } from '../../i18n/phrases.ts';
import type { Phrase } from '../../i18n/phrases.ts';
import { seeded } from '../world/chance.ts';
import type { Box } from '../world/sim.ts';
import { HABITS } from './habits.ts';
import type { Kind } from './habits.ts';
import { openPhraseBook, spotFor, startTalk } from './talk.ts';

const KINDS = Object.keys(HABITS) as Kind[];
const STEP = 0.1;
/** What it says in two minutes, each line with when it starts and for how long, in seconds. */
function listen(seed: number, touchedAt?: number, mayStart: (at: number) => boolean = () => true) {
    const random = seeded(seed);
    const talk = startTalk('octopus', random, openPhraseBook(random));
    const lines: { phrase: Phrase; at: number; lasts: number }[] = [];
    let was: Phrase | undefined;
    for (let at = 0; at < 120; at += STEP) {
        if (touchedAt !== undefined && Math.abs(at - touchedAt) < STEP / 2) talk.answer();
        const phrase = talk.step(STEP, mayStart(at));
        if (phrase && phrase !== was) lines.push({ phrase, at, lasts: 0 });
        if (phrase) lines.at(-1)!.lasts += STEP;
        was = phrase;
    }
    return lines;
}
const SEEDS = Array.from({ length: 300 }, (_, seed) => seed + 1);

describe('the lines', () => {
    // How many, how long and what they say is the owner's: any line may change. How each language is written:
    // src/i18n/dictionaries.test.ts
    it('are there for each kind, for all of them and for a press', () => {
        for (const kind of ['any', 'touched', ...KINDS] as const) expect(PHRASES[kind].length, kind).toBeGreaterThan(0);
    });

    it("are its kind's own or for all, none again until all have been said", () => {
        for (const kind of KINDS) {
            const book = openPhraseBook(seeded(5));
            const said = Array.from({ length: 400 }, () => book.of(kind));
            const all: readonly Phrase[] = [...PHRASES.any, ...PHRASES[kind]];
            expect(new Set(said)).toEqual(new Set(all));
            const own: readonly Phrase[] = PHRASES[kind];
            const its = said.filter((phrase) => own.includes(phrase));
            for (let round = 0; round + own.length <= its.length; round += own.length)
                expect(new Set(its.slice(round, round + own.length)).size).toBe(own.length);
        }
    });
});

describe('a creature', () => {
    it('says nothing, one line or two as it goes, a moment after it comes in and long enough to be read', () => {
        const spoken = SEEDS.map((seed) => listen(seed));
        expect(new Set(spoken.map(({ length }) => length))).toEqual(new Set([0, 1, 2]));
        for (const { phrase, at, lasts } of spoken.flat()) {
            expect(at).toBeGreaterThan(1);
            // Twenty characters a second is a fast reader
            expect(lasts).toBeGreaterThan(Math.max(phrase.en.length, phrase.fr.length) / 20 + 1);
            expect(lasts).toBeLessThan(Math.max(phrase.en.length, phrase.fr.length) / 8 + 3);
        }
    });

    it('answers a press at times, at once, whatever it was saying', () => {
        const answers: readonly Phrase[] = PHRASES.touched;
        const spoken = SEEDS.map((seed) => listen(seed, 6));
        const answered = spoken.map((lines) => lines.filter(({ phrase }) => answers.includes(phrase)));
        const some = answered.filter(({ length }) => length > 0);
        expect(some.length).toBeGreaterThan(SEEDS.length * 0.35);
        expect(some.length).toBeLessThan(SEEDS.length * 0.75);
        for (const [first] of some) expect(first!.at).toBeCloseTo(6, 0);
    });

    it('waits for room to speak; an answer that comes too late is left unsaid', () => {
        for (const seed of SEEDS)
            for (const { at } of listen(seed, 6, (now) => now >= 30)) expect(at).toBeGreaterThan(29);
        const answers: readonly Phrase[] = PHRASES.touched;
        const late = SEEDS.flatMap((seed) => listen(seed, 6, (now) => now >= 30));
        expect(late.length).toBeGreaterThan(100);
        expect(late.filter(({ phrase }) => answers.includes(phrase))).toEqual([]);
    });
});

describe('where a line stands', () => {
    const WATER = { left: 0, top: 100, width: 800, height: 500 };
    const LINE = { width: 200, height: 40 };
    const REACH = { up: 50, down: 60 };
    /** Whether it stands over a creature in the middle of this water, with the words there. */
    const over = (words: Box) => spotFor(LINE, { x: 400, y: 300 }, REACH, WATER, words)?.isUnder === false;

    it('is over its creature, pointing at it', () => {
        expect(spotFor(LINE, { x: 400, y: 300 }, REACH, WATER)).toEqual({
            left: 300,
            top: 200,
            along: 100,
            isUnder: false
        });
    });

    it('is under it where the surface or the words take the room over it', () => {
        expect(spotFor(LINE, { x: 400, y: 180 }, REACH, WATER)).toMatchObject({ top: 250, isUnder: true });
        const words = { left: 250, top: 100, width: 300, height: 140 };
        expect(spotFor(LINE, { x: 400, y: 300 }, REACH, WATER, words)).toMatchObject({ top: 370, isUnder: true });
        expect(spotFor(LINE, { x: 100, y: 300 }, REACH, WATER, words)).toMatchObject({ isUnder: false });
    });

    it('stays where it is beside the words, over or under them, a little off them', () => {
        // It stands over its creature, from 300 to 500 across and 200 to 240 down
        const [across, down] = [
            { top: 100, height: 200 },
            { left: 200, width: 400 }
        ];
        expect(over({ ...across, left: 80, width: 200 })).toBe(true);
        expect(over({ ...across, left: 80, width: 215 })).toBe(false);
        expect(over({ ...across, left: 520, width: 200 })).toBe(true);
        expect(over({ ...across, left: 505, width: 200 })).toBe(false);
        expect(over({ ...down, top: 100, height: 80 })).toBe(true);
        expect(over({ ...down, top: 100, height: 95 })).toBe(false);
        expect(over({ ...down, top: 260, height: 200 })).toBe(true);
        expect(over({ ...down, top: 245, height: 200 })).toBe(false);
    });

    it('stays on the side it is on while there is room, not to jump from one to the other', () => {
        expect(spotFor(LINE, { x: 400, y: 300 }, REACH, WATER, undefined, true)).toMatchObject({ isUnder: true });
        expect(spotFor(LINE, { x: 400, y: 520 }, REACH, WATER, undefined, true)).toMatchObject({ isUnder: false });
    });

    it('stays off the walls, still pointing at its creature', () => {
        expect(spotFor(LINE, { x: 20, y: 300 }, REACH, WATER)).toMatchObject({ left: 10, along: 10 });
        expect(spotFor(LINE, { x: 790, y: 300 }, REACH, WATER)).toMatchObject({ left: 590, along: 200 });
    });

    it('is nowhere when there is no room over it or under it', () => {
        expect(spotFor(LINE, { x: 400, y: 150 }, { up: 50, down: 450 }, WATER)).toBeUndefined();
        expect(spotFor(LINE, { x: 400, y: 300 }, REACH, WATER, WATER)).toBeUndefined();
    });
});
