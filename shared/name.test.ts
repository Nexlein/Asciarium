import { describe, expect, it } from 'vitest';
import { NAME_INPUT_MAX, NAME_MAX, checkName, foldName, nameLength, normalName } from './name.ts';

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
        ['Straße', 'Straße'],
        ['Işık', 'Işık'],
        ['Þór', 'Þór'],
        ['Đorđe', 'Đorđe'],
        ["D'Artagnan_2-b", "D'Artagnan_2-b"]
    ])("Latin letters, accents, digits, space, - ' and _: %s", (raw, name) => {
        expect(accepted(raw)).toBe(name);
    });

    it("reads typographic apostrophes and the ʻokina as ' (French Apple keyboards type ’, German and Spanish ones ´)", () => {
        expect(accepted(`L${cp(0xb4)}ami`)).toBe("L'ami");
        expect(accepted('L`ami')).toBe("L'ami");
        expect(accepted(`${cp(0x149)}ami`)).toBe("'nami");
        expect(accepted(`L${cp(0x2019)}ami`)).toBe("L'ami");
        expect(accepted(`L${cp(0x2018)}ami`)).toBe("L'ami");
        expect(accepted(`L${cp(0x2bc)}ami`)).toBe("L'ami");
        expect(accepted(`Hawai${cp(0x2bb)}i`)).toBe("Hawai'i");
        expect(accepted(`L${cp(0xff40)}ami`)).toBe("L'ami");
    });

    it('normalises with NFKC: full-width letters, ligatures, decomposed accents, other spaces', () => {
        expect(accepted(cp(0xff2e, 0xff45, 0xff4d, 0xff4f))).toBe('Nemo');
        expect(accepted(`${cp(0xfb01)}sh`)).toBe('fish');
        expect(accepted(`Zoe${cp(0x301)}`)).toBe('Zoé');
        expect(accepted(`Big${cp(0xa0)}Fish`)).toBe('Big Fish');
    });

    it('reads the hyphen and the non-breaking hyphen as -', () => {
        expect(accepted(`Jean${cp(0x2010)}Paul`)).toBe('Jean-Paul');
        expect(accepted(`Jean${cp(0x2011)}Paul`)).toBe('Jean-Paul');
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
        // 33 emoji are 66 UTF-16 units: the cap fires before the character check would
        expect(refused('🐟'.repeat(33))).toBe('too-long');
        expect(accepted(`a${' '.repeat(NAME_INPUT_MAX - 1)}`)).toBe('a');
    });

    it(`more than ${NAME_MAX} characters once NFKC has spelled out ligatures`, () => {
        // The ligature ﬃ spells out as three letters: one more than NAME_MAX would fit
        expect(refused(cp(0xfb03).repeat(Math.ceil((NAME_MAX + 1) / 3)))).toBe('too-long');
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
        [
            'a letter with a mark Unicode has no single character for (Yoruba)',
            `Ad${cp(0xe9)}b${cp(0xe1)}y${cp(0x1ecd, 0x300)}`
        ],
        ['emoji', 'Nemo 🐟'],
        ['markup', '<b>Nemo</b>'],
        ['multiplication sign', `a${cp(0xd7)}b`],
        ['Arabic digit', `Nemo${cp(0x661)}`],
        ['ƒ, a hooked f', `${cp(0x192)}ish`],
        ['ȝ, yogh, close to 3', `b${cp(0x21d)}ast`],
        ['ƅ, tone six', `${cp(0x185)}itch`],
        ['Ʌ, turned V', `${cp(0x245)}dmin`],
        ['Ɂ, glottal stop, close to ?', `Nemo${cp(0x241)}`],
        ['ƽ, tone five, close to 5', `Nemo${cp(0x1bd)}`],
        ['Ə, schwa, upper case', `${cp(0x18f)}li`],
        ['ə, schwa, lower case', `${cp(0x259)}li`],
        ['ĸ, kra', `${cp(0x138)}at`]
    ])('other scripts, look-alikes, marks and symbols: %s', (_label, raw) => {
        expect(refused(raw)).toBe('bad-character');
    });

    it('a name with no letter', () => {
        expect(refused('123')).toBe('no-letter');
        expect(refused("'_-")).toBe('no-letter');
    });
});

describe('foldName', () => {
    it.each([
        ['Ærøskøbing', 'aeroskobing'],
        ['Straße', 'strasse'],
        ['İzmir', 'izmir'],
        ['Işık', 'isik'],
        ['Đorđe', 'dorde'],
        ['Þór', 'thor'],
        ['Nguyễn', 'nguyen'],
        ["D'Artagnan_2-b", "d'artagnan_2-b"]
    ])('reads %s as %s', (name, folded) => {
        expect(foldName(name)).toBe(folded);
    });

    it('turns every name the check accepts into ASCII: no character from all of Unicode hides from the word check', () => {
        const hiding: string[] = [];
        for (let point = 0; point <= 0x10ffff; point += 1) {
            if (point >= 0xd800 && point <= 0xdfff) continue;
            const result = checkName(`a${String.fromCodePoint(point)}`);
            if (result.ok && !/^[a-z0-9 '_-]+$/.test(foldName(result.name))) hiding.push(point.toString(16));
        }
        expect(hiding).toEqual([]);
    });
});

describe('nameLength', () => {
    it('counts code points, not UTF-16 units', () => {
        expect(nameLength('é')).toBe(1);
        expect(nameLength('🐟')).toBe(1);
        expect(nameLength('Nemo')).toBe(4);
    });
});

describe('the name rules', () => {
    it('keeps a name to 16 code points, and what is typed to 64 UTF-16 units (ADR 0004)', () => {
        expect(NAME_MAX).toBe(16);
        expect(NAME_INPUT_MAX).toBe(64);
    });
});

describe('normalName', () => {
    it('is the name checkName reads, accepted or not, so a counter on the page counts what the server will', () => {
        expect(normalName(`  ${cp(0xff22)}ulle   d${cp(0x2019)}or `)).toBe("Bulle d'or");
        // The ligature ﬁ spells out as two letters: past NAME_MAX, whole, and counted as spelled out
        const long = NAME_MAX / 2 + 1;
        expect(normalName(cp(0xfb01).repeat(long))).toBe('fi'.repeat(long));
        expect(nameLength(normalName(cp(0xfb01).repeat(long)))).toBe(NAME_MAX + 2);
        // What the check refuses stays, for it to refuse
        expect(normalName('a\tb')).toBe('a\tb');
    });
});
