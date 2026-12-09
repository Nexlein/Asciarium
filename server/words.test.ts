import { describe, expect, it } from 'vitest';
import { checkName, foldName } from '../shared/name.ts';
import { isRefusedName } from './words.ts';
import {
    ALLOWED,
    ANYWHERE_EVEN_SHORT,
    OWNER_WORDS,
    RESERVED_ANYWHERE,
    RESERVED_WORDS,
    WHOLE_WORDS
} from './words/extra.ts';
import { ENGLISH, FRENCH } from './words/ldnoobw.ts';

/** A name as the API checks it: `checkName` first, then the words. */
function refused(raw: string): boolean {
    const result = checkName(raw);
    if (!result.ok) throw new Error(`${raw}: refused by checkName (${result.error})`);
    return isRefusedName(result.name);
}

describe('isRefusedName', () => {
    it.each([
        ['a listed word', 'Bastard'],
        ['in French, accents or not', 'Enculé'],
        ['without accents', 'encule'],
        ['inside a name', 'Fishbastard'],
        ['with separators', 'b-a-s-t-a-r-d'],
        ['with spaces', 'B A S T A R D'],
        ['with leetspeak', 'B4st4rd'],
        ['with repeated letters', 'Baaastaaard'],
        ['all at once', 'b-4-a-5-t-a-r-d'],
        ['a strong short word inside another', 'Fishfuck'],
        ['a strong short word, in leetspeak', '5h1t'],
        ['a short word alone', 'Ass'],
        ['a short word with digits', 'Ass2'],
        ['a short word among others', 'Big Ass Fish'],
        ['a short French word', 'Con'],
        ['a phrase of the list, run together', 'Filsdepute'],
        ['a reserved name', 'Nexlein'],
        ['a reserved name, dressed up', 'N3xle1n_fan'],
        ['a reserved name with a capital I for the l, alike in the sans-serif', 'NexIein'],
        ['the site', 'Asciarium2'],
        ['the old name', 'aquarium'],
        ['a reserved word', 'Admin'],
        ['a reserved word, dressed up', '4dmin_1'],
        ['the owner', 'Owner'],
        ['next to an allowed word', 'Twinklefuck'],
        ['a strong word over the start of an allowed one', 'Shitanche'],
        ['a strong word over the start of an allowed one, again', 'Cuntanche'],
        ['a strong word over the end of an allowed one', 'Twatwinkle'],
        ['a strong word over the end of an allowed one, later in the name', 'Hi Twatwinkle'],
        ['a strong word starting in the end of an allowed one, later in the name', 'Big Therapistwat'],
        ['a strong word sharing letters with an allowed one', 'Shitherapist'],
        ['an allowed word spread over two words', 'The Rapist'],
        ['a short word after a capital', 'BigCock'],
        ['a short word between capitals', 'SuckMyCock'],
        ['a short word after a short one', 'MyDick'],
        ['a short word spelled over letters', 'Big A S S'],
        ['a short word cut in two', 'Fuc K'],
        ['a reserved word before a capital', 'AdminFish'],
        ['a reserved word after a capital', 'TheAdmin'],
        ['the owner, after a capital', 'SiteOwner'],
        ['an l for an i', 'nlgger'],
        ['a v for a u', 'fvck'],
        ['a v for a u, again', 'cvnt'],
        ["one of the owner's words", 'Hitler4ever'],
        ['a spelling the lists miss', 'Phuk'],
        ['a spelling the lists miss, short', 'Big Fuq'],
        ['a short word run into another, which the owner listed', 'Dumbass'],
        ['the same, spelled over words', 'd-u-m-b-a-s-s'],
        ['a strong word that an allowed one holds, without it', 'Twatch'],
        ['a hate phrase over two words', 'Sieg Heil'],
        ['a French insult, accents or not', 'Bâtard']
    ])('refuses %s: %s', (_label, name) => {
        expect(refused(name)).toBe(true);
    });

    it.each([
        ['Nemo'],
        ['Dory'],
        ["D'Artagnan"],
        ['Zoé'],
        ['Butterfly'],
        ['Button'],
        ['Spoon'],
        ['Grape'],
        ['Peacock'],
        ['Peacocks'],
        ['Raccoons'],
        ['Cocoons'],
        ['Scatter'],
        ['Among Us'],
        ['Canal'],
        ['Assia'],
        ['Classic'],
        ['Constance'],
        ['Culotte'],
        ['Badminton'],
        ['Downer'],
        ['Dickens'],
        ['Hancock'],
        ['Peter'],
        ['Péter'],
        ['Tanche'],
        ['Twinkle'],
        ['Spunky'],
        ['Skeeter'],
        ['Therapist'],
        ['Scunthorpe'],
        // An allowed word later in the name excuses its letters at their place there, not at the start of the name
        ['Big Scunthorpe'],
        ['Hi Twinkle'],
        ['1Ab Scunthorpe'],
        ['Essex'],
        ['Glub Glub 42'],
        ['Fish 455'],
        ['Fish It'],
        ['Push It'],
        ['Sushi Time'],
        ['Splash It'],
        ['Josh Ito'],
        ['Shiitake'],
        ['Swanky'],
        ['Wankel'],
        ['Salopette'],
        ['Pussycat'],
        ['Chatterbox'],
        ['Moby Dick'],
        ['MobyDick'],
        // Common words that hold a listed one
        ['Saltwater Fish'],
        ['Smartwatch'],
        ['Nightwatch'],
        ['Connect'],
        ['Connexion'],
        ['Amusement'],
        ['Aboutissement'],
        ['Électrique'],
        ['Symétrique'],
        ['Specialist'],
        ['Spécialiste'],
        ['Socialism'],
        ['Chatter'],
        ['Bitterling'],
        ['Bitten'],
        ['Chiller'],
        ['Tilt'],
        ['Trapping'],
        ['Hell Fish'],
        ['Folie'],
        // Innocent words whose letters hold one the owner listed only as a whole word
        ['Big Asset'],
        ['Fat Assassin'],
        ['Smart Assistant']
    ])('lets %s swim', (name) => {
        expect(refused(name)).toBe(false);
    });

    it('refuses every listed and reserved word that a name could hold', () => {
        const words = [
            ...ENGLISH,
            ...FRENCH,
            ...OWNER_WORDS,
            ...ANYWHERE_EVEN_SHORT,
            ...RESERVED_ANYWHERE,
            ...RESERVED_WORDS,
            ...WHOLE_WORDS
        ];
        const passing = words.filter((word) => {
            const result = checkName(word);
            return result.ok && !ALLOWED.includes(foldName(word)) && !isRefusedName(result.name);
        });
        expect(passing).toEqual([]);
    });

    it('lets every allowed word swim', () => {
        expect(ALLOWED.filter((word) => refused(word))).toEqual([]);
    });

    it('keeps the lists clean: lower case, no duplicates', () => {
        for (const list of [
            ANYWHERE_EVEN_SHORT,
            RESERVED_ANYWHERE,
            RESERVED_WORDS,
            OWNER_WORDS,
            WHOLE_WORDS,
            ALLOWED
        ]) {
            expect(list.every((word) => word === word.toLowerCase())).toBe(true);
            expect(new Set(list).size).toBe(list.length);
        }
    });

    it('has known limits, which the owner can mend in extra.ts', () => {
        // A strong word inside an innocent name that is not allowed yet
        expect(refused('Yamashita')).toBe(true);
        // In lower case, nothing says where one word ends and the next begins
        expect(refused('mydick')).toBe(false);
        // A strong word cut where a capital or a sign starts a new word, after a glued prefix: as Fish It must swim
        expect(refused('BigfuCk')).toBe(false);
        expect(refused('Bigfu-ck')).toBe(false);
        // A long word read across two innocent ones
        expect(refused('You Pinch')).toBe(true);
    });

    it('checks the hardest names of the longest length fast', () => {
        const names = ['aaaaaaaaaaaaaaab', 'a b c d e f g h', 'aBaBaBaBaBaBaBaB', 's.h.i.t.a.n.c.h'];
        const start = performance.now();
        for (let run = 0; run < 1000; run += 1) for (const name of names) isRefusedName(name);
        // Guards against catastrophic backtracking, which takes minutes, not seconds: the margin is for a busy shared
        // runner, so a slow machine never fails it
        expect(performance.now() - start).toBeLessThan(5000);
    });
});
