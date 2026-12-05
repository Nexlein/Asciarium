import { describe, expect, it } from 'vitest';
import { NAME_INPUT_MAX, NAME_MAX, checkName, nameLength } from './name.ts';

// Invisible and look-alike characters by code point, so the test reads the same in any editor
const cp = (...points: number[]) => String.fromCodePoint(...points);

const accepted = (raw: string) => {
    const result = checkName(raw);
    return result.ok ? result.name : `refused: ${result.error}`;
};
const refused = (raw: string) => {
    const result = checkName(raw);
    return result.ok ? `accepted: ${result.name}` : result.error;
};

describe('checkName accepts', () => {
    it.each([
        ['Nemo', 'Nemo'],
        ['Zoé', 'Zoé'],
        ['Łódź', 'Łódź'],
        ['Ștefan', 'Ștefan'],
        ['Nguyễn', 'Nguyễn'],
        ['Ærøskøbing', 'Ærøskøbing'],
        ["D'Artagnan_2-b", "D'Artagnan_2-b"]
    ])("Latin letters, accents, digits, space, - ' and _: %s", (raw, name) => {
        expect(accepted(raw)).toBe(name);
    });

    it("reads typographic apostrophes as ' (French Apple keyboards type ’)", () => {
        expect(accepted(`L${cp(0x2019)}ami`)).toBe("L'ami");
        expect(accepted(`L${cp(0x2018)}ami`)).toBe("L'ami");
        expect(accepted(`L${cp(0x2bc)}ami`)).toBe("L'ami");
    });

    it('normalises with NFKC: full-width letters, ligatures, decomposed accents, other spaces', () => {
        expect(accepted(cp(0xff2e, 0xff45, 0xff4d, 0xff4f))).toBe('Nemo');
        expect(accepted(`${cp(0xfb01)}sh`)).toBe('fish');
        expect(accepted(`Zoe${cp(0x301)}`)).toBe('Zoé');
        expect(accepted(`Big${cp(0xa0)}Fish`)).toBe('Big Fish');
    });

    it('collapses spaces and trims the ends', () => {
        expect(accepted('  Big   Fish  ')).toBe('Big Fish');
    });

    it(`takes up to ${NAME_MAX} characters, counted after normalisation`, () => {
        expect(accepted('a'.repeat(NAME_MAX))).toBe('a'.repeat(NAME_MAX));
        expect(accepted(`e${cp(0x301)}`.repeat(NAME_MAX))).toBe('é'.repeat(NAME_MAX));
    });
});

describe('checkName refuses', () => {
    it('an empty name, or spaces only', () => {
        expect(refused('')).toBe('empty');
        expect(refused('   ')).toBe('empty');
    });

    it(`more than ${NAME_MAX} characters`, () => {
        expect(refused('a'.repeat(NAME_MAX + 1))).toBe('too-long');
    });

    it(`raw input over ${NAME_INPUT_MAX} UTF-16 units, before any other check`, () => {
        expect(refused('a'.repeat(NAME_INPUT_MAX + 1))).toBe('too-long');
        expect(refused(cp(0x200b).repeat(NAME_INPUT_MAX + 1))).toBe('too-long');
    });

    it.each([
        ['zero-width space', `Ne${cp(0x200b)}mo`],
        ['byte order mark', `${cp(0xfeff)}Nemo`],
        ['bidi override', `Nemo${cp(0x202e)}`],
        ['Hangul filler', `Nemo${cp(0x3164)}`],
        ['tab', 'Big\tFish'],
        ['line break', 'Big\nFish'],
        ['trailing tab', 'Nemo\t'],
        ['control character', `Nemo${cp(0x7)}`]
    ])('invisible and control characters, never dropped: %s', (_label, raw) => {
        expect(refused(raw)).toBe('bad-character');
    });

    it.each([
        ['Cyrillic е', `N${cp(0x435)}mo`],
        ['Greek Ν', `${cp(0x39d)}emo`],
        ['IPA ɐ', `${cp(0x250)}bc`],
        ['small capital ᴀ', `${cp(0x1d00)}bc`],
        ['click letter ǃ', `Nemo${cp(0x1c3)}`],
        ['combining mark with no precomposed letter', `q${cp(0x303)}`],
        ['stacked accents', `e${cp(0x301, 0x301)}`],
        ['emoji', 'Nemo 🐟'],
        ['markup', '<b>Nemo</b>'],
        ['multiplication sign', `a${cp(0xd7)}b`],
        ['Arabic digit', `Nemo${cp(0x661)}`]
    ])('other scripts, look-alikes, marks and symbols: %s', (_label, raw) => {
        expect(refused(raw)).toBe('bad-character');
    });

    it('a name with no letter', () => {
        expect(refused('123')).toBe('no-letter');
        expect(refused("'_-")).toBe('no-letter');
    });
});

describe('nameLength', () => {
    it('counts code points, not UTF-16 units', () => {
        expect(nameLength('é')).toBe(1);
        expect(nameLength('🐟')).toBe(1);
        expect(nameLength('Nemo')).toBe(4);
    });
});
