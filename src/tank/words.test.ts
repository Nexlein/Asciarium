import { describe, expect, it } from 'vitest';
import { NAME_MAX } from '../../shared/name.ts';
import { NEMO, member } from '../../tests/fixtures.ts';
import {
    askText,
    countText,
    dateText,
    daysText,
    describedText,
    doingText,
    colourText,
    copiedText,
    drawnText,
    fedText,
    fullText,
    linkErrorText,
    linkedGoneText,
    searchFoundText,
    linkedHereText,
    linksOfText,
    linksTabText,
    linksText,
    longDaysText,
    madeText,
    makeFailedText,
    marksText,
    nameCountText,
    nameErrorText,
    notAddedText,
    ownText,
    reportText,
    sinceText,
    spokenText,
    statesText
} from './words.ts';

describe('the count', () => {
    it('says how many fish swim, in each language', () => {
        expect(countText(24, 'en')).toBe('24 fish');
        expect(countText(1, 'en')).toBe('1 fish');
        expect(countText(24, 'fr')).toBe('24\u00a0poissons');
        expect(countText(1, 'fr')).toBe('1\u00a0poisson');
    });

    it('says the tank is empty when no fish swims', () => {
        expect(countText(0, 'en')).toBe('No fish yet.');
        expect(countText(0, 'fr')).toBe("Aucun poisson pour l'instant.");
    });
});

// Intl.PluralRules picks the form: French takes 0 as singular, but every count says 0 apart, and a French million
// ("many") takes the plural
describe('a count, in each language', () => {
    const made = new Date(2026, 11, 3, 12).toISOString();

    it.each([
        ['en', 0, 'No fish yet.', 'No fish is hungry.', 'No fish has this link.', 'arrived today'],
        ['en', 1, '1 fish', '1 fish comes to eat.', '1 fish has this link.', '1 day in the tank'],
        ['en', 2, '2 fish', '2 fish come to eat.', '2 fish have this link.', '2 days in the tank'],
        ['en', 1_000_000, '1000000 fish', '1000000 fish come to eat.', '1000000 fish have this link.', '1000000 days'],
        ['fr', 0, "Aucun poisson pour l'instant.", "Aucun poisson n'a faim.", "Aucun poisson n'a ce lien.", 'arrivé'],
        ['fr', 1, '1\u00a0poisson', 'Un poisson vient manger.', 'Un poisson a ce lien.', '1\u00a0jour dans'],
        [
            'fr',
            2,
            '2\u00a0poissons',
            '2\u00a0poissons viennent manger.',
            '2\u00a0poissons ont ce lien.',
            '2\u00a0jours'
        ],
        [
            'fr',
            1_000_000,
            '1000000\u00a0poissons',
            '1000000\u00a0poissons viennent',
            '1000000\u00a0poissons ont',
            '1000000\u00a0jours'
        ]
    ] as const)('%s, %i: %j', (lang, count, swim, fed, found, days) => {
        expect(countText(count, lang)).toBe(swim);
        expect(fedText(count, lang)).toContain(fed);
        expect(searchFoundText(count, lang)).toContain(found);
        expect(longDaysText(made, day(3 + count), lang)).toContain(days);
    });

    it.each([
        ['en', 1, '1 fish swims in the tank: Nemo.'],
        ['en', 2, '2 fish swim in the tank: Nemo and Nemo.'],
        ['en', 1_000_000, '1000000 fish swim in the tank, including Nemo, Nemo and Nemo.'],
        ['fr', 1, "Un seul poisson nage dans l'aquarium\u00a0: Nemo."],
        ['fr', 2, "2\u00a0poissons nagent dans l'aquarium\u00a0: Nemo et Nemo."],
        ['fr', 1_000_000, "1000000\u00a0poissons nagent dans l'aquarium, dont Nemo, Nemo et Nemo."]
    ] as const)('%s, %i fish described: %j', (lang, count, described) => {
        expect(
            describedText(
                Array.from({ length: count }, () => 'Nemo'),
                lang
            )
        ).toBe(described);
    });
});

describe('the described image', () => {
    const names = ['Nemo', 'Ada', 'Bubbles', 'Dory', 'Zed'];

    it('names one fish, or every fish up to three', () => {
        expect(describedText(['Nemo'], 'en')).toBe('1 fish swims in the tank: Nemo.');
        expect(describedText(names.slice(0, 3), 'en')).toBe('3 fish swim in the tank: Nemo, Ada and Bubbles.');
        expect(describedText(names.slice(0, 2), 'fr')).toBe(
            "2\u00a0poissons nagent dans l'aquarium\u00a0: Nemo et Ada."
        );
        expect(describedText(['Bulle'], 'fr')).toBe("Un seul poisson nage dans l'aquarium\u00a0: Bulle.");
    });

    it('names the first three among more', () => {
        expect(describedText(names, 'en')).toBe('5 fish swim in the tank, including Nemo, Ada and Bubbles.');
        expect(describedText(names, 'fr')).toBe("5\u00a0poissons nagent dans l'aquarium, dont Nemo, Ada et Bubbles.");
    });

    it('says the tank is empty when no fish swims', () => {
        expect(describedText([], 'en')).toBe('No fish yet.');
    });
});

describe("a fish's date", () => {
    // Made at 23:30 on 3 December in the visitor's own time zone, whatever the machine running the tests
    const made = new Date(2026, 11, 3, 23, 30).toISOString();

    it("is the day it was made, in the visitor's time zone, as digits", () => {
        expect(dateText(made)).toBe('2026-12-03');
        expect(dateText(new Date(2026, 0, 9, 0, 5).toISOString())).toBe('2026-01-09');
    });

    it('counts the days in the tank by the calendar: the date shown and the count agree', () => {
        expect(daysText(made, new Date(2026, 11, 3, 23, 50).getTime(), 'en')).toBe('today');
        expect(daysText(made, new Date(2026, 11, 3, 23, 50).getTime(), 'fr')).toBe("aujourd'hui");
        expect(daysText(made, new Date(2026, 11, 4, 0, 10).getTime(), 'en')).toBe('1 d');
        expect(daysText(made, new Date(2026, 11, 13, 12, 0).getTime(), 'fr')).toBe('10\u00a0j');
    });

    it("never counts below 0 when the visitor's clock runs behind", () => {
        expect(daysText(made, new Date(2026, 11, 1).getTime(), 'en')).toBe('today');
    });

    it("says on a fish's picture since when it swims, in words, the first of the month as French writes it", () => {
        expect(sinceText(made, 'en')).toBe('In the tank since 3 December 2026');
        expect(sinceText(new Date(2026, 11, 1, 9).toISOString(), 'fr')).toBe(
            "Dans l'aquarium depuis le 1er décembre 2026"
        );
        expect(sinceText(new Date(2026, 11, 1, 9).toISOString(), 'en')).toBe('In the tank since 1 December 2026');
    });
});

describe("a fish's marks", () => {
    it("are the visitor's own fish and the newest, in that order, in each language", () => {
        expect(marksText({ own: true, newest: true }, 'en')).toEqual(['Your fish', 'Newest']);
        expect(marksText({ own: false, newest: true }, 'fr')).toEqual(['Dernier arrivé']);
        expect(marksText({ own: false, newest: false }, 'en')).toEqual([]);
    });
});

describe("a fish's states", () => {
    it("say when reports hide the visitor's own fish, and when the visitor reported a fish, in each language", () => {
        expect(statesText({ hidden: true, reported: false }, 'en')).toEqual(['Hidden']);
        expect(statesText({ hidden: false, reported: true }, 'fr')).toEqual(['Signalé']);
        expect(statesText({ hidden: true, reported: true }, 'fr')).toEqual(['Masqué', 'Signalé']);
        expect(statesText({ hidden: false, reported: false }, 'en')).toEqual([]);
    });
});

describe('a report', () => {
    it('is asked for with the name of the fish, in each language', () => {
        expect(askText({ name: 'Nemo', number: 7 }, 'en')).toBe(
            'Report Nemo? Enough reports hide a fish until it is checked.'
        );
        // French puts a space before "?", one that never breaks the line there
        // The owner's fish, which reports never hide
        expect(askText({ name: 'Nexlein', number: 0 }, 'en')).toBe('Report Nexlein? Every report is checked.');
        expect(askText({ name: 'Nemo', number: 7 }, 'fr')).toBe(
            "Signaler Nemo\u00a0? Après plusieurs signalements, un poisson est masqué jusqu'à sa vérification."
        );
    });

    it('says what became of it', () => {
        expect(reportText('reported', 'Nemo', 'en')).toBe('Thank you. Nemo has been reported.');
        expect(reportText('reported', 'Nemo', 'fr')).toBe('Merci. Le poisson Nemo a bien été signalé.');
        expect(reportText('too-many', 'Nemo', 'en')).toBe(
            'Too many reports from your network today. Try again tomorrow.'
        );
        expect(reportText('gone', 'Nemo', 'fr')).toBe("Ce poisson a déjà quitté l'aquarium.");
        expect(reportText('failed', 'Nemo', 'en')).toBe('The report could not be sent. Try again later.');
        expect(reportText('failed', 'Nemo', 'fr')).toBe("Impossible d'envoyer le signalement. Réessayez plus tard.");
    });

    it('takes a name as it is, even one that looks like a replacement pattern', () => {
        expect(askText({ name: "$& $' $1", number: 7 }, 'en')).toBe(
            "Report $& $' $1? Enough reports hide a fish until it is checked."
        );
        expect(reportText('reported', '$&', 'en')).toBe('Thank you. $& has been reported.');
    });
});

describe("the visitor's own fish", () => {
    it('says when reports hide it or it was removed, and nothing otherwise', () => {
        expect(ownText('hidden', 'en')).toBe('Your fish is hidden while it is checked.');
        expect(ownText('hidden', 'fr')).toBe("Votre poisson est masqué le temps d'une vérification.");
        expect(ownText('removed', 'en')).toBe('Your fish was removed.');
        expect(ownText('removed', 'fr')).toBe('Votre poisson a été retiré.');
        expect(ownText('swimming', 'en')).toBe('');
        expect(ownText('none', 'fr')).toBe('');
    });
});

/** Noon on this day of December 2026, in the visitor's time zone. */
const day = (date: number) => new Date(2026, 11, date, 12, 0).getTime();

describe('a fish read aloud from the list', () => {
    // Made at 23:30 on 3 December in the visitor's own time zone, as the date shown
    const fish = {
        ...NEMO,
        id: '00000000-0000-4000-8000-000000000012',
        number: 12,
        name: 'Nemo',
        createdAt: new Date(2026, 11, 3, 23, 30).toISOString()
    };
    const mine = member(fish, { own: true });

    it('gives its name, number, date in words, days in the tank and marks', () => {
        expect(spokenText(mine, day(6), 'en')).toBe('Nemo, #12, 3 December 2026, 3 days in the tank, Your fish');
        // "n°" kept with its number by a no-break space
        expect(spokenText(mine, day(6), 'fr')).toBe(
            "Nemo, n°\u00a012, 3 décembre 2026, 3\u00a0jours dans l'aquarium, Votre poisson"
        );
    });

    it('says last that its links are under the rows, when it has any', () => {
        const linked = member({ ...fish, links: { github: 'Nexlein' } });
        expect(spokenText(linked, day(6), 'en')).toBe('Nemo, #12, 3 December 2026, 3 days in the tank, links below');
        expect(spokenText(member({ ...fish, links: {} }), day(6), 'en')).not.toContain('links');
    });

    it('says "day" for one, and "arrived today" on the day it was made', () => {
        expect(spokenText(mine, day(4), 'en')).toContain(', 1 day in the tank,');
        expect(spokenText(mine, day(3), 'en')).toContain(', arrived today,');
        expect(spokenText(mine, day(4), 'fr')).toContain(", 1\u00a0jour dans l'aquarium,");
        expect(spokenText(mine, day(3), 'fr')).toContain(", arrivé aujourd'hui,");
    });

    it('says the first of the month as French says it: "1er"', () => {
        const first = { ...mine, fish: { ...fish, createdAt: new Date(2026, 11, 1, 9, 0).toISOString() } };
        expect(spokenText(first, day(6), 'fr')).toContain(', 1er décembre 2026,');
        expect(spokenText(first, day(6), 'en')).toContain(', 1 December 2026,');
    });

    it('ends with its days when it has no mark, and gives both marks when it has both', () => {
        expect(spokenText({ ...mine, own: false }, day(6), 'en')).toBe(
            'Nemo, #12, 3 December 2026, 3 days in the tank'
        );
        expect(spokenText({ ...mine, newest: true }, day(6), 'en')).toMatch(/, Your fish, Newest$/);
    });

    it('ends with what it is up to, for the row chosen', () => {
        const linked = member({ ...fish, links: { github: 'Nexlein' } });
        expect(spokenText(linked, day(6), 'en', 'Resting')).toMatch(/, links below, Resting$/);
        expect(spokenText(linked, day(6), 'en', '')).toMatch(/, links below$/);
    });

    it('ends with its states: hidden, then reported', () => {
        expect(spokenText({ ...mine, hidden: true }, day(6), 'en')).toMatch(/, Your fish, Hidden$/);
        expect(spokenText({ ...mine, own: false, reported: true }, day(6), 'fr')).toMatch(
            /, 3\u00a0jours dans l'aquarium, Signalé$/
        );
    });
});

/** The names of two fish, by their ids. */
const nameOf = (id: string) => ({ a: 'Nemo', b: '$& Bob' })[id];

describe('what a fish is up to', () => {
    it('says it in a few words, in each language', () => {
        expect(doingText({ kind: 'hungry' }, nameOf, 'en')).toBe('Hungry');
        expect(doingText({ kind: 'hungry' }, nameOf, 'fr')).toBe('A faim');
        expect(doingText({ kind: 'looks', at: 'mouse', id: 'mouse-3' }, nameOf, 'fr')).toBe('Vous regarde');
        expect(doingText({ kind: 'looks', at: 'octopus', id: 'octopus-0' }, nameOf, 'en')).toBe('Watching the octopus');
        expect(doingText({ kind: 'leads', count: 4 }, nameOf, 'fr')).toBe('Mène une bande de 4');
    });

    it('names the other fish, as it is written', () => {
        expect(doingText({ kind: 'follows', id: 'a' }, nameOf, 'en')).toBe('Following Nemo');
        expect(doingText({ kind: 'followed', id: 'b' }, nameOf, 'fr')).toBe('Suivi par $& Bob');
        expect(doingText({ kind: 'looks', at: 'fish', id: 'a' }, nameOf, 'en')).toBe('Looking at Nemo');
    });

    it('is swimming about once the other is no longer there', () => {
        expect(doingText({ kind: 'follows', id: 'gone' }, nameOf, 'en')).toBe('Swimming about');
    });
});

describe("a hue's colour, as a swatch reads it", () => {
    it('names the colour on the oklch circle', () => {
        expect(colourText(25, 'body', 'en')).toBe('red');
        expect(colourText(25, 'body', 'fr')).toBe('rouge');
    });

    // The hues of the plain colours on the oklch circle, and the edges between names
    it.each([
        [0, 'pink'],
        [9, 'pink'],
        [10, 'red'],
        [29, 'red'],
        [45, 'orange'],
        [70, 'orange'],
        [110, 'yellow'],
        [142, 'green'],
        [195, 'cyan'],
        [264, 'blue'],
        [300, 'purple'],
        [334, 'purple'],
        [335, 'pink'],
        [359, 'pink']
    ])('%i is %s', (hue, colour) => {
        expect(colourText(hue, 'eye', 'en')).toBe(colour);
    });
});

describe('making a fish, in words', () => {
    it('says a fish drawn at random part by part, each with its colour, and its size', () => {
        const drawn = {
            tail: '}<',
            body: '#',
            eye: 'O',
            size: 4,
            colours: { tail: 220, body: 'ink', eye: 25 }
        } as const;
        expect(drawnText(drawn, 'en')).toBe('Tail: curly, blue. Body: scaly, no colour. Eye: big, red. Size: large.');
        expect(drawnText(drawn, 'fr')).toBe(
            'Queue\u00a0: bouclée, bleue. Corps\u00a0: écailleux, sans couleur. Œil\u00a0: grand, rouge. Taille\u00a0: grande.'
        );
    });

    it('agrees the colour with its part in French: "queue" is feminine, "corps" masculine', () => {
        const green = {
            tail: '>=',
            body: '=',
            eye: 'o',
            size: 2,
            colours: { tail: 130, body: 130, eye: 130 }
        } as const;
        expect(drawnText(green, 'fr')).toBe(
            'Queue\u00a0: striée, verte. Corps\u00a0: rayé, vert. Œil\u00a0: rond, vert. Taille\u00a0: petite.'
        );
        // The swatches agree with their part too
        expect(colourText(130, 'tail', 'fr')).toBe('verte');
        expect(colourText(130, 'body', 'fr')).toBe('vert');
        expect(colourText(130, 'eye', 'fr')).toBe('vert');
    });

    it('counts the name against its longest', () => {
        expect(nameCountText(5, 'en')).toBe(`5/${NAME_MAX}`);
        expect(nameCountText(NAME_MAX + 2, 'fr')).toBe(`${NAME_MAX + 2}/${NAME_MAX}`);
    });

    it('says why a name is refused, by the rules or by the server', () => {
        expect(nameErrorText('empty', 'en')).toBe('Give your fish a name.');
        expect(nameErrorText('too-long', 'en')).toBe(`${NAME_MAX} characters at most.`);
        expect(nameErrorText('too-long', 'fr')).toBe(`${NAME_MAX}\u00a0caractères maximum.`);
        expect(nameErrorText('bad-character', 'en')).toBe(
            "Latin letters (accents allowed), digits, spaces, apostrophes ('), underscores (_) and hyphens (-) only."
        );
        expect(nameErrorText('bad-character', 'fr')).toBe(
            "Lettres latines (avec ou sans accent), chiffres, espaces, apostrophes ('), tirets bas (_) et traits d'union (-) uniquement."
        );
        expect(nameErrorText('no-letter', 'fr')).toBe('Le nom doit contenir une lettre.');
        expect(nameErrorText('refused', 'en')).toBe('Choose another name.');
    });

    it('says what stopped the fish, in the pane', () => {
        expect(makeFailedText('too-many', 'en')).toBe('Too many new fish from your network. Try again later.');
        expect(makeFailedText('tank-full', 'fr')).toBe(
            "L'aquarium n'accepte plus de nouveaux poissons aujourd'hui. Revenez demain."
        );
        expect(makeFailedText('failed', 'en')).toBe('The fish could not be added. Try again.');
    });

    it('says the new fish swims, its name as it is', () => {
        expect(madeText('Bulle', 'en')).toBe('Your fish Bulle swims in the tank.');
        expect(madeText('$&', 'fr')).toBe("Votre poisson $& nage dans l'aquarium.");
    });
});

describe("a fish's links, in words", () => {
    it('says why a link is refused, naming its kind when it is no address of that kind', () => {
        expect(linkErrorText('linkedin', 'not-a-link', 'en')).toBe(
            'Not a LinkedIn profile: paste its address, or just the username in it.'
        );
        expect(linkErrorText('github', 'not-a-link', 'fr')).toBe(
            "Ce n'est pas un compte GitHub\u00a0: collez son adresse, ou seulement le pseudo qu'elle contient."
        );
        expect(linkErrorText('site', 'not-a-link', 'en')).toBe('Not a web address.');
        expect(linkErrorText('site', 'not-https', 'fr')).toBe('Adresses https uniquement.');
        expect(linkErrorText('site', 'too-long', 'en')).toBe('Too long.');
        expect(linkErrorText('github', 'refused', 'en')).toBe('This link cannot be shown. Choose another.');
    });

    it('says what became of the links sent', () => {
        expect(linksText('saved', 'en')).toBe('Links saved. Visitors who open the page see them within a minute.');
        expect(linksText('bad-link', 'fr')).toBe("Vos liens n'ont pas été enregistrés\u00a0: l'un d'eux a été refusé.");
        expect(linksText('no-fish', 'en')).toBe('Your fish no longer swims: you can no longer change its links.');
        expect(linksText('too-many', 'fr')).toBe("Trop de modifications aujourd'hui. Réessayez demain.");
        expect(linksText('links-locked', 'en')).toBe(
            "The publisher took your fish's links off: you can no longer change them."
        );
        expect(linksText('failed', 'en')).toBe('The links could not be saved. Try again.');
    });

    it("names the maker's tab for the links, with how many are typed", () => {
        expect(linksTabText(0, 'en')).toBe('Links');
        expect(linksTabText(2, 'en')).toBe('Links (2)');
        expect(linksTabText(3, 'fr')).toBe('Liens (3)');
    });

    it("names a fish's links, its name as it is", () => {
        expect(linksOfText('Nemo', 'en')).toBe("Nemo's links");
        expect(linksOfText('$&', 'fr')).toBe('Liens de $&');
    });

    it('says a fish was not added, after its name or a link was refused', () => {
        expect(notAddedText('name', 'en')).toBe('Your fish was not added. Choose another name.');
        expect(notAddedText('link', 'en')).toBe('Your fish was not added. Check its links.');
    });
});

describe('a search by link', () => {
    it('says how many fish have the link, none apart, in each language', () => {
        expect(searchFoundText(0, 'en')).toBe('No fish has this link.');
        expect(searchFoundText(1, 'en')).toBe('1 fish has this link. Choose it to bring it here.');
        expect(searchFoundText(3, 'en')).toBe('3 fish have this link. Choose one to bring it here.');
        expect(searchFoundText(0, 'fr')).toBe("Aucun poisson n'a ce lien.");
        expect(searchFoundText(1, 'fr')).toBe('Un poisson a ce lien. Choisissez-le pour le faire venir.');
        expect(searchFoundText(3, 'fr')).toBe('3\u00a0poissons ont ce lien. Choisissez-en un pour le faire venir.');
    });
});

describe('a link to a fish', () => {
    it('says the fish it brings, or that none swims with its number, in each language', () => {
        expect(linkedHereText({ name: 'Nemo', number: 42 }, 'en')).toBe('Here is Nemo, #42.');
        expect(linkedHereText({ name: 'Nemo', number: 42 }, 'fr')).toBe('Voici Nemo, n°\u00a042.');
        expect(linkedGoneText(42, 'en')).toBe('Fish #42 is no longer in the tank.');
        expect(linkedGoneText(42, 'fr')).toBe("Le poisson n°\u00a042\u00a0n'est plus dans l'aquarium.");
    });

    it('keeps a name as it is, whatever it holds', () => {
        expect(linkedHereText({ name: '$& {number}', number: 7 }, 'en')).toBe('Here is $& {number}, #7.');
    });

    it('says whether the link was copied', () => {
        expect(copiedText(true, 'en')).toBe('Link copied.');
        expect(copiedText(false, 'en')).toBe('The link could not be copied.');
        expect(copiedText(true, 'fr')).toBe('Lien copié.');
        expect(copiedText(false, 'fr')).toBe('Impossible de copier le lien.');
    });
});

describe('the line said once a pinch has fallen in', () => {
    it('says how many fish came to eat, that none was hungry, or that the water has enough', () => {
        expect(fedText(3, 'en')).toBe('3 fish come to eat.');
        expect(fedText(1, 'en')).toBe('1 fish comes to eat.');
        expect(fedText(0, 'en')).toBe('No fish is hungry.');
        expect(fedText(3, 'fr')).toBe('3\u00a0poissons viennent manger.');
        expect(fedText(1, 'fr')).toBe('Un poisson vient manger.');
        expect(fedText(0, 'fr')).toBe("Aucun poisson n'a faim.");
        expect(fullText('en')).toBe('There is enough food in the water already.');
        expect(fullText('fr')).toBe("Il y a déjà assez à manger dans l'eau.");
    });
});
