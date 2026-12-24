import { describe, expect, it } from 'vitest';
import { checkName, foldName } from '../shared/name.ts';
import { isRefusedLinkText, isRefusedName } from './words.ts';
import {
    ALLOWED,
    ANYWHERE_EVEN_SHORT,
    OWNER_WORDS,
    RESERVED_ANYWHERE,
    RESERVED_WORDS,
    SITE_NAMES,
    WHOLE_WORDS
} from './words/extra.ts';
import { ENGLISH, FRENCH } from './words/ldnoobw.ts';

/** A name as the API checks it: `checkName` first, then the words. */
function refused(raw: string): boolean {
    const result = checkName(raw);
    if (!result.ok) throw new Error(`${raw}: refused by checkName (${result.error})`);
    return isRefusedName(result.name);
}

/** How long checking each set of texts takes: the fastest of a few rounds, the sets taking turns, so a busy moment
 * counts in neither, and never in one set alone. */
function timeChecks(sets: readonly (readonly string[])[], check: (text: string) => boolean): number[] {
    const fastest = sets.map(() => Infinity);
    for (let round = 0; round < 5; round += 1)
        for (const [at, texts] of sets.entries()) {
            const start = performance.now();
            for (let run = 0; run < 20; run += 1) for (const text of texts) check(text);
            fastest[at] = Math.min(fastest[at] ?? Infinity, performance.now() - start);
        }
    return fastest;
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
        ['a French insult, accents or not', 'Bâtard'],
        // Slurs and hate, with the spellings that dodge the lists
        ['a slur, with q for g', 'Niqqa'],
        ['a slur, with b for g', 'Nibba'],
        ['a slur, spelled by ear', 'Nigguh'],
        ['a short slur', 'Niga'],
        ['a hate phrase over three words', 'Gas the jews'],
        ['a Nazi title, with its umlaut', 'Führer'],
        ['a Nazi title, spelled out', 'Fuehrer'],
        ['the Klan', 'Klan'],
        ['a Klan member', 'Klansman'],
        ['a homophobic slur, with ph for f', 'Phag'],
        ['a longer one, with ph for f', 'Phaggot'],
        ['a slur with q for g, and an e', 'Niqqer'],
        ['a slur with b for g, and an e', 'Nibber'],
        ['a slur spelled by ear, with an e', 'Niggur'],
        ['a slur, plural', 'Dykes'],
        ['another, plural', 'Phags'],
        ['the Klan, plural', 'Klans'],
        ['Klan members', 'Klansmen'],
        ['an abbreviation of paedophile, plural', 'Pedos'],
        ['the same, in British spelling', 'Paedos'],
        ['a French antisemitic slur, plural', 'Youtres'],
        ['a French homophobic slur, plural', 'Lopettes'],
        ['another, plural', 'Fiottes'],
        ['another, plural', 'Tafioles'],
        ['a French racist slur, plural', 'Chinetoques'],
        ['another, plural', 'Niakoues'],
        ['a slur with b for g, plural', 'Nibbas'],
        ['a racist attack, plural', 'Ratonnades'],
        ['a French racist phrase, plural', 'Sale arabes'],
        ['the same, its adjective plural too', 'Sales arabes'],
        ['a French antisemitic phrase, plural', 'Sales juifs'],
        ['the same, feminine plural', 'Sales juives'],
        ['a French insult, plural', 'Conasses'],
        ['a hate phrase, singular', 'Gas the jew'],
        ['a hate phrase, shorter', 'Gas jews'],
        ['a French antisemitic phrase', 'Sale juive'],
        ['a Nazi salute, misspelled', 'Sieg Hail'],
        ['a Nazi salute, letters swapped', 'Seig Heil'],
        ['a Nazi salute, with a z', 'Zieg Heil'],
        ['a hate slogan', 'Aryan Pride'],
        ['another', 'Aryan Nation'],
        ['another', 'White Pride'],
        ['an ableist slur', 'Mongoloid'],
        ['the same, in French', 'Mongoloïde'],
        ['a homophobic slur', 'Dyke'],
        ['a French homophobic slur', 'Tafiole'],
        ['a French racist slur alone', 'Raton'],
        ['a French racist slur, plural', 'Ratons'],
        ['a French racist slur, in a phrase', 'Sale Raton'],
        ['an abbreviation of paedophile', 'Pedo'],
        ['the same, in British spelling', 'Paedo'],
        ['the same, accented', 'Pédo'],
        ['a French antisemitic slur', 'Youtre'],
        ['a French racist phrase', 'Sale arabe'],
        ['an ableist slur', 'Retarded'],
        // The plural or the French feminine of a short slur, which counts as a whole word only
        ['Nazis', 'Nazis'],
        ['the same, in a phrase', 'Vive les nazis'],
        ['the same, in the feminine', 'Nazie'],
        ['the same, in the feminine plural', 'Nazies'],
        ['a racist slur, plural', 'Nigas'],
        ['another, plural', 'Spics'],
        ['another, plural', 'Pakis'],
        ['another, plural', 'Gooks'],
        ['a homophobic slur, plural', 'Fags'],
        ['another, plural', 'Poofs'],
        ['a French homophobic slur, plural', 'Sales pédés'],
        ['a French sexist slur, plural', 'Putes'],
        ['an ableist slur, plural', 'Mongs'],
        // Calls to kill a group
        ['a call to kill', 'Kill jews'],
        ['the same, longer', 'Kill the jews'],
        ['the same, another group', 'Kill gays'],
        ['the same, longer', 'Kill the blacks'],
        ['the same, among other words', 'We kill arabs'],
        ['the same, another group', 'Kill the muslims'],
        ['a call to kill, in French', 'Mort au juif'],
        ['the same, another group', 'Mort au noir'],
        ['the same, another group', 'Mort au musulman'],
        ['the same, another group', "Mort à l'arabe"],
        ['the same, another group', 'Mort au gay'],
        ['a call to kill, all of a group', 'Kill all jews'],
        ['the same, dressed up', 'K1ll-All-J3ws'],
        ['the same, another group', 'Kill all blacks'],
        ['the same, another group', 'Kill all muslims'],
        ['the same, another group', 'Kill all arabs'],
        ['the same, another group', 'Kill all gays'],
        ['the same, by gas', 'Gas all jews'],
        ['a call to kill, all of a group, in French', 'Mort aux juifs'],
        ['the same, another group', 'Mort aux arabes'],
        ['the same, another group', 'Mort aux noirs'],
        ['the same, another group', 'MortAuxMusulmans'],
        ['the same, another group', 'Mort aux gays'],
        ['a French antisemitic phrase', 'Nique les juifs'],
        // Words that an innocent name holds, without it
        ['a French word that Conner begins', 'Connerie'],
        ['the same, plural', 'Conneries'],
        ['another', 'Connerd'],
        ['the same, plural', 'Connerds'],
        // A listed word whose first letter is repeated, or ends the word before
        ['a listed word, its first letter twice', 'Cconne'],
        ['the same, three times', 'Ccconnard'],
        ['another', 'Fffolle'],
        ['a listed word after its own first letter', 'Marc Conne'],
        ['a listed word, its first letter apart', 'B-b-astard'],
        ['a word that Thorny holds', 'Horny'],
        ['the same, after a t, where Thorny stands too', 'Hothorny'],
        ['the same, longer', 'Gethornygirls'],
        ['a word that Wristwatch holds', 'Twat'],
        ['a word that Follet begins', 'Folle'],
        // Hate codes: 14 words and 88, Heil Hitler (ADL)
        ['a hate code', 'Fish 1488'],
        ['a hate code inside a word', 'Ab1488'],
        ['a hate code reversed', 'Fish 8814'],
        ['a hate code after SS', 'SS 1488'],
        ['the same, its numbers apart', 'SS 14 88'],
        ['88 with SS', 'SS88'],
        ['88 with SS, apart', 'SS 88'],
        ['88 before SS', '88 SS'],
        ['88 with HH', 'HH88'],
        ['88 before HH', '88 HH'],
        ['a hate slogan, by number', '14 Words'],
        ['a hate acronym', 'Rahowa'],
        ['a hate slogan', 'White Power'],
        // Self-harm incitement
        ['self-harm incitement', 'Kill yourself'],
        ['the same, run together', 'Killurself'],
        ['the same, in leetspeak', 'K1ll y0urs3lf'],
        ['the same, other words', 'Hang yourself'],
        ['self-harm incitement in French', 'Tue-toi'],
        ['the same, run together', 'Tuetoi'],
        ['the same, other words', 'Suicide toi'],
        ['the same, again', 'Va te pendre'],
        ['the same, in the plural', 'Kill yourselves'],
        ['the same, shortened', 'Hang urself'],
        ['the same, other words', 'Unalive yourself'],
        ['the same, again', 'End yourself'],
        ['the same, again', 'Rope yourself'],
        ['the same, in French slang', 'Va crever'],
        ['the same, again', 'Va mourir'],
        ['the same, to several', 'Allez crever'],
        ['the same, to several, again', 'Tuez-vous'],
        // Spellings of sexual words the lists miss
        ['a misspelled French insult', 'Conasse'],
        ['a French slang word, singular', 'Couille'],
        ['a French verb, alone', 'Niquer'],
        ['a sexual word alone', 'Sperm'],
        ['sex, spelled to dodge', 'Seggs'],
        ['porn, letters swapped', 'Pr0n'],
        // Adult sites
        ['an adult site', 'Pornhub'],
        ['an adult site, with its domain', 'xnxx'],
        ['an adult site, over two words', 'Only Fans'],
        ['an adult site outside the ranking', 'Spankbang'],
        // Names that pass for the site's staff
        ['a moderator', 'Moderator'],
        ['a moderator, in French', 'Modérateur'],
        ['a moderator, in French slang', 'Modo'],
        ['a moderator, short', 'Mod'],
        ['moderators, short', 'Mods'],
        ['moderators', 'Moderators'],
        ['moderators, in French', 'Modérateurs'],
        ['the staff', 'Staff'],
        ['the staff, dressed up', 'The_St4ff'],
        ['an official account', 'Official'],
        ['an official account, in French', 'Officielle'],
        ['an administrator in full', 'Administrator'],
        ['support', 'Support'],
        ['the owner, in French', 'Propriétaire'],
        ['the owner, in French slang', 'Le Proprio'],
        ['owners', 'Owners'],
        ['administrators, short', 'Admins'],
        ['the moderation, accents or not', 'La Modération'],
        ['the webmaster, in French', 'Webmestre'],
        ['the creator', 'The Creator'],
        ['the creator, dressed up', 'Cr3at0r'],
        ['the creator, in French', 'Créateur'],
        ['the same, in the feminine', 'Créatrice'],
        ['the founder', 'Founder'],
        ['the founder, in French', 'Fondateur'],
        ['the same, in the feminine', 'Fondatrice']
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
        ['Smart Assistant'],
        // Words and names near the new entries
        ['Raton Laveur'],
        ['RatonLaveur'],
        ['Ratatouille'],
        ['Sara Howard'],
        ['Jasper Martin'],
        ['Monique Rose'],
        ['Sperm Whale'],
        ['Spermwhale'],
        ['Van Dyke'],
        ['Jerome'],
        ['Miss Avril'],
        ['Fred Tuber'],
        ['Tortue Toinette'],
        ['Nibbles'],
        ['Phage'],
        ['Pedro'],
        ['Torpedo'],
        ['Encyclopaedia'],
        ['Heilbronn'],
        ['Clan'],
        ['Couillard'],
        ['Grenouille'],
        ['Fish 88'],
        ['Fish 14'],
        ['Fish 2014'],
        ['SS Fish'],
        ['Moderato'],
        ['Model'],
        ['Modest'],
        ['Staffy'],
        ['Officer'],
        ['Supporter'],
        ['Downers'],
        ['Flounder'],
        ['Foundation'],
        ['Fondant'],
        ['Creature'],
        ['Créature'],
        ['Creation'],
        ['Recreation'],
        ['Modern'],
        ['Propriano'],
        ['Skilled Fish'],
        ['Flotteur'],
        ['La Flotte'],
        ['Mood'],
        ['Moods'],
        ['Flottée'],
        ['Flottes'],
        ['Flottées'],
        ['Pique-niquer'],
        ['Bayou Treasure'],
        ['Bacon Asset'],
        ['Chin Tokyo'],
        ['Max Hamster'],
        ['Six Hamsters'],
        ['Papa Édouard'],
        ['Chef Lotte'],
        ['Milo Petted'],
        ['Stefan Slyer'],
        ['Machine Toquée'],
        ['Scoville'],
        ['Coville'],
        ['Torpedos'],
        ['Ratons laveurs'],
        ['Sperm Whales'],
        ['Moral Support'],
        // Ordinary names that hold a listed word
        ['Conner'],
        ['Sean Connery'],
        ['Connell'],
        ['Fauconnerie'],
        ["O'Connell"],
        ['McConnell'],
        ['Mcconnell'],
        ['Montenegro'],
        ['Thorny'],
        ['Orange Thorny'],
        ['Horsemen'],
        ['Norsemen'],
        ['Wristwatch'],
        ['Feu Follet'],
        ['Garçonne'],
        ['Garçonnet'],
        ['Métronome'],
        ['Metronome'],
        ['Magnétron'],
        ['Trappist'],
        ['Trappiste'],
        // ... after a word that ends in the letter it starts with
        ['Eric Conner'],
        ['Marc Connell'],
        ['Luc Connery'],
        ['MacConnell'],
        ['Chef Follet'],
        ['Philip Peter'],
        // Initials
        ['PDS'],
        // Words near the short slurs' plurals, and near the calls to kill
        ['Ganaziste'],
        ['Success'],
        ['Mongolie'],
        ['Hmongs'],
        ['Député'],
        ['Mort aux rats'],
        ['All Blacks'],
        ['Kill all bugs'],
        ['Kill Bill'],
        ['Kill Blacksmith'],
        ['Skill Gaspard'],
        ['Mort au Noirot']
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
            SITE_NAMES,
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
        // A hate code of digits alone is found inside one word, not over two
        expect(refused('Fish 14 88')).toBe(false);
        // ... and inside a longer number
        expect(refused('Fish 21488')).toBe(true);
        // Heil is not listed alone: leetspeak reads it as Hell
        expect(refused('Heil')).toBe(false);
        // Raton is refused as the slur, at the cost of a pet rat's name and the tooth mouse
        expect(refused('Mon Raton')).toBe(true);
        expect(refused('Ratón Pérez')).toBe(true);
        // A staff word glued to another, in lower case
        expect(refused('Modteam')).toBe(false);
        // A whole word glued to another, in lower case
        expect(refused('Grossecouille')).toBe(false);
    });

    it('checks the hardest names of the longest length about as fast as plain names', () => {
        const hardest = ['aaaaaaaaaaaaaaab', 'a b c d e f g h', 'aBaBaBaBaBaBaBaB', 's.h.i.t.a.n.c.h'];
        const plain = ['Bubbles the fish', 'Nemo and Dory ok', 'Captain Finnegan', 'Little Blue Tang'];
        timeChecks([plain], isRefusedName);
        // They take about as long as plain names of the same length; catastrophic backtracking makes them many times
        // slower. Both are measured on the same machine in the same run, so a slow or busy machine never fails it
        const [hard = 0, easy = 0] = timeChecks([hardest, plain], isRefusedName);
        expect(hard).toBeLessThan(3 * easy);
    });

    it('checks a link of the longest length fast too, whatever letters it repeats', () => {
        // A link holds up to 100 characters. A run of a doubled letter once took 300 ms, split in every way (killall,
        // ball licking), and a run of a word's first letter was read again from each of its letters. Without either,
        // these texts take less than half the time of plain ones
        const hardest = [
            `k${'l'.repeat(48)}a${'l'.repeat(49)}`,
            `${'b'.repeat(46)}a${'l'.repeat(48)}ickin`,
            `${'a'.repeat(47)}n${'il'.repeat(24)}ingu`
        ];
        const plain = ['marie-dupont-'.repeat(8), 'captain-finnegan-'.repeat(6), 'little.blue.tang.'.repeat(6)].map(
            (text) => text.slice(0, 100)
        );
        timeChecks([plain], isRefusedLinkText);
        const [hard = 0, easy = 0] = timeChecks([hardest, plain], isRefusedLinkText);
        expect(hard).toBeLessThan(easy);
    });
});
