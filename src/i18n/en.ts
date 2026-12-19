// The page's words in English. src/i18n/fr.ts has the same keys: its type, Dictionary, makes tsc check it. Texts signed
// off by the owner on 2026-12-05 (the tank's on 2026-12-06, the share picture's description on 2026-12-07), to revisit
// once he sees the page. Changed on 2026-12-09 (reports, the name's characters, a fish's first day, the sizes, the
// missing page) and on 2026-12-13 (Download, the date on a fish's picture): awaits the owner's sign-off. The search
// by link's signed off for V1 on 2026-12-14. The legal page's (legal), written on 2026-12-14, signed off the same
// day; accuracy fixes on 2026-12-14 after review.
import type { BODIES, EYES, SIZES, TAILS } from '../../shared/fish.ts';
import type { LinkKind } from '../../shared/links.ts';

// The colours' names: English keeps the same words whatever part they colour (maker: colours, tailColours)
const COLOURS = {
    red: 'red',
    orange: 'orange',
    yellow: 'yellow',
    green: 'green',
    cyan: 'cyan',
    blue: 'blue',
    purple: 'purple',
    pink: 'pink'
};

/** The words the tank's script reads in the browser (src/i18n/dictionaries.ts, WORDS); the rest of `en`, below, goes
 * into the pages as they are built, so the script never carries it. */
export const enTank = {
    /** The tank's words, filled in by src/tank/words.ts: {count} and {number} numbers, {name} a fish's name, {names} a
     * list of names. A fish's number as English writes it; the long days are a row of the list of fish, shown and read
     * aloud, and a fish made today says so instead of counting 0. */
    tank: {
        countOne: '1 fish',
        countOther: '{count} fish',
        describedOne: '1 fish swims in the tank: {names}.',
        describedFew: '{count} fish swim in the tank: {names}.',
        describedMany: '{count} fish swim in the tank, including {names}.',
        days: '{count} d',
        daysToday: 'today',
        number: '#{number}',
        // The day in a long date on the 1st: "1 December 2026"
        firstOfMonth: '1',
        longDaysOne: '{count} day in the tank',
        longDaysOther: '{count} days in the tank',
        longDaysToday: 'arrived today',
        yours: 'Your fish',
        newest: 'Newest',
        hidden: 'Hidden',
        reported: 'Reported',
        list: 'List of fish',
        empty: 'No fish yet.',
        error: 'The fish could not be loaded. Try again later.',
        ownHidden: 'Your fish is hidden while it is checked.',
        ownRemoved: 'Your fish was removed.',
        report: 'Report this fish',
        reportAsk: 'Report {name}? Enough reports hide a fish until it is checked.',
        reportYes: 'Report',
        reportNo: 'Cancel',
        reportDone: 'Thank you. {name} has been reported.',
        reportTooMany: 'Too many reports from your network today. Try again tomorrow.',
        reportGone: 'This fish has already left the tank.',
        reportFailed: 'The report could not be sent. Try again later.',
        download: 'Download',
        copyLink: 'Copy link',
        linkCopied: 'Link copied.',
        copyFailed: 'The link could not be copied.',
        linkedHere: 'Here is {name}, {number}.',
        linkedGone: 'Fish {number} is no longer in the tank.',
        searchLabel: 'Find a fish by LinkedIn or GitHub',
        searchPrompt: 'Link or username',
        search: 'Search',
        searching: 'Searching…',
        searchNotLink: 'Type a LinkedIn or GitHub link, or a username.',
        searchNone: 'No fish has this link.',
        searchFoundOne: '1 fish has this link. Choose it to bring it here.',
        searchFoundOther: '{count} fish have this link. Choose one to bring it here.',
        searchTooMany: 'Too many searches from your network today. Try again tomorrow.',
        searchFailed: 'The search failed. Try again later.',
        searchResults: 'Fish with this link',
        since: 'In the tank since {date}',
        feed: 'Feed',
        fedOne: '1 fish comes to eat.',
        fedOther: '{count} fish come to eat.',
        fedNone: 'No fish is hungry.',
        fedFull: 'Enough food in the water for now.'
    },
    /** Making the visitor's fish, filled in by src/tank/words.ts: {count} and {max} numbers, {name} the fish's name.
     * The parts' names are read aloud in place of their characters, and the colours' names in place of their swatches.
     * `drawn` says each part of a fish drawn at random to screen readers, {part} a part's name and {value} its shape,
     * colour or size; `tailColours` are the colours' names for the tail, there and on its swatches, which French agrees
     * with "queue". */
    maker: {
        make: 'Make your fish',
        title: 'Your fish',
        name: 'Name',
        prompt: 'Name it',
        count: '{count}/{max}',
        tail: 'Tail',
        body: 'Body',
        eye: 'Eye',
        parts: 'Your fish, part by part, then its links',
        shape: 'Shape',
        size: 'Size',
        colour: 'Colour',
        ink: 'No colour',
        same: 'Same colour everywhere',
        random: 'Surprise me',
        drawn: '{part}: {value}.',
        send: 'Add to the tank',
        cancel: 'Cancel',
        made: 'Your fish {name} swims in the tank.',
        empty: 'Give your fish a name.',
        tooLong: '{max} characters at most.',
        badCharacter:
            "Latin letters (accents allowed), digits, spaces, apostrophes ('), underscores (_) and hyphens (-) only.",
        noLetter: 'The name needs a letter.',
        refused: 'Choose another name.',
        notAdded: 'Your fish was not added. Choose another name.',
        tooMany: 'Too many new fish from your network. Try again later.',
        tankFull: 'The tank takes no more new fish today. Come back tomorrow.',
        failed: 'The fish could not be added. Try again.',
        tails: {
            '><': 'Forked',
            '}<': 'Curly',
            ']<': 'Square',
            '>=': 'Lined',
            '>-': 'Thin',
            '>>': 'Double'
        } satisfies Record<(typeof TAILS)[number], string>,
        bodies: {
            '(': 'Round',
            '{': 'Curly',
            '[': 'Square',
            '#': 'Scaly',
            '=': 'Striped',
            '~': 'Wavy'
        } satisfies Record<(typeof BODIES)[number], string>,
        eyes: {
            '°': 'Small',
            o: 'Round',
            O: 'Big',
            '*': 'Star',
            '@': 'Spiral',
            x: 'Cross'
        } satisfies Record<(typeof EYES)[number], string>,
        sizes: { 2: 'Small', 3: 'Medium', 4: 'Large' } satisfies Record<(typeof SIZES)[number], string>,
        colours: COLOURS,
        tailColours: COLOURS
    },
    /** A fish's links (docs/adr/0033-links-on-a-fish.md), filled in by src/tank/words.ts: {name} a fish's name. One
     * word per kind of link (`LINKS` in shared/links.ts): a kind missing here fails the typecheck. */
    links: {
        kinds: { linkedin: 'LinkedIn', github: 'GitHub', site: 'Website' } satisfies Record<LinkKind, string>,
        placeholders: {
            linkedin: 'linkedin.com/in/your-name',
            github: 'github.com/your-name',
            site: 'your-site.com'
        } satisfies Record<LinkKind, string>,
        notA: {
            linkedin: 'Not a LinkedIn profile: paste its address, or just the name in it.',
            github: 'Not a GitHub account: paste its address, or just the name in it.',
            site: 'Not a web address.'
        } satisfies Record<LinkKind, string>,
        legend: 'Links, if you like',
        hint: "Shown on your fish's card, to everyone. Add only your own: no one checks them.",
        edit: 'Your links',
        save: 'Save links',
        close: 'Close',
        saved: 'Links saved. Others see them within a minute.',
        noFish: 'Your fish no longer swims: its links cannot change.',
        tooMany: 'Too many changes today. Try again tomorrow.',
        failed: 'The links could not be saved. Try again.',
        tooLong: 'Too long.',
        notHttps: 'Only https addresses.',
        refused: 'This link cannot be shown. Choose another.',
        notAdded: 'Your fish was not added. Check its links.',
        notSaved: 'Your links were not saved: one was refused.',
        of: "{name}'s links",
        newTab: '(opens in a new tab)',
        has: 'links below',
        tab: 'Links',
        tabCount: 'Links ({count})',
        locked: "Your fish's links were taken off by the tank's owner: they no longer change."
    }
};

/** Every English word: the tank's script's (enTank), and those only the templates take ({{key}}). */
export const en = {
    page: {
        title: 'Asciarium · nexlein.dev',
        description: 'A shared ASCII aquarium: every visitor adds one fish, and everyone watches them swim.',
        shareImageAlt: 'ASCII fish of many colours swimming in a dark aquarium, under the word Asciarium.',
        intro: 'One fish per visitor, all swimming together.',
        noScript: 'The fish need JavaScript to swim.',
        skip: 'Skip to the tank',
        footer: 'A nexlein.dev project',
        legal: 'Legal notice and privacy'
    },
    ...enTank,
    /** The hint a first visit finds under the words (docs/adr/0040-a-hint-for-a-first-visit.md), in the page as
     * built: each line for a mouse, then for a finger (`Touch`). The feeding line names the button to feed
     * (`tank.feed`) as it reads. `label` names the hint for screen readers, and `done` a line ticked. */
    hint: {
        label: 'Tips',
        look: 'Point at a fish, or pick one in the list, to see its card',
        lookTouch: 'Tap a fish, or pick one in the list, to see its card',
        feed: 'Press Feed, then click the water',
        feedTouch: 'Press Feed, then tap the water',
        done: 'Done.',
        close: 'Got it'
    },
    controls: {
        label: 'Display',
        otherLanguage: 'Français',
        theme: 'Choose a theme',
        pause: 'Pause animations'
    },
    themes: {
        midnight: 'Midnight',
        daylight: 'Daylight'
    },
    notFound: {
        title: 'Page not found · Asciarium',
        heading: 'No fish here.',
        text: 'This page does not exist, or it swam away.',
        home: 'Back to the tank'
    },
    /** The legal page (legal.html). Each row of what the tank keeps: its item and who sees it, how long (`meta`), then
     * a few short lines. Its numbers and the names around them are tested against the code (src/i18n/legal.test.ts). */
    legal: {
        title: 'Legal notice and privacy · Asciarium',
        description: 'What Asciarium keeps about you, why and for how long; who publishes and hosts it; your rights.',
        heading: 'Legal notice and privacy',
        intro: 'What the tank keeps, why, and for how long.',
        home: 'Back to the tank',
        keeps: {
            title: 'What the tank keeps',
            fish: {
                item: 'Your fish',
                meta: 'public · until removed',
                what: 'Its name, shapes, colours, size, number, identifier, and the date and time it was made. Making a fish is up to you.',
                after: 'Once it is removed, only its number and identifier stay: the number is never given again, and your browser learns its fish is gone.'
            },
            links: {
                item: 'Its links',
                meta: 'public · until you take them off',
                what: "If you add them: LinkedIn, GitHub, your own site, shown on your fish's card.",
                own: 'Add only your own: no one checks them. The publisher may take a link off.',
                change: 'Change or remove them at any time with Your links: a link taken off leaves the store at once; others may still see it for about a minute, longer if the store is down.'
            },
            cookie: {
                item: 'One cookie',
                meta: 'your browser · 400 days',
                what: "holds your fish's signed identifier, set when you make one.",
                why: 'It recognises your fish when you come back, refuses a second one, and lets you report and change your links.',
                age: 'It lasts 400 days, renewed on each visit, even after your fish is removed. Strictly necessary to a service you asked for, it needs no consent.'
            },
            network: {
                item: 'Network codes',
                meta: 'never shown · 24 hours at most',
                what: "Two one-way codes of your network, from your IP address (IPv6: its /64) and from its range (IPv4 /24, IPv6 /48), made with a secret key and the day's date: they change every day.",
                why: 'They hold back abuse: bots, mass reports, too many searches.',
                gone: 'The database deletes them within 24 hours; a server forgets its counts at its first request of the next UTC day, or when it stops. Asciarium never stores the IP address itself.'
            },
            reports: {
                item: 'Your reports',
                meta: 'the publisher · 24 hours',
                what: "The fish reported, your fish's identifier, your range's code and the time, deleted after 24 hours.",
                hide: 'Reports from 3 network ranges within 24 hours hide a fish until the publisher checks it, 5 fish a day at most. Yours count once your fish is a day old.',
                decision: 'No decision with a legal effect is automated.'
            },
            searches: {
                item: 'Your searches',
                meta: 'not kept',
                what: 'What you search, a LinkedIn or GitHub name, travels in the address of the request the page sends. Asciarium keeps none of it.',
                vercel: "Vercel's request logs see it as they see any address, and its network keeps the answer about a minute."
            },
            choices: {
                item: 'Your choices',
                meta: 'your browser only',
                what: 'Theme, language, pause, and whether you put the first-visit tips away: kept in your browser, sent nowhere.',
                keys: 'Their keys:',
                local: "Downloading a fish's picture and feeding the fish happen in your browser alone."
            },
            nothing: {
                item: 'Nothing else',
                meta: 'that is all',
                what: 'No audience measurement, no ads, nothing loaded from other sites.'
            }
        },
        who: {
            title: 'Who',
            publisher: 'Publisher',
            publisherText: 'Nielsen COMBE--BRACCIALE, as a private individual.',
            host: 'Host',
            hostText: 'Vercel Inc., 440 N Barranca Avenue #4133, Covina, CA 91723, United States.'
        },
        rights: {
            title: 'Your rights',
            remove: 'Removing a fish or a link',
            removeText: "Yours or anyone's: email its number to",
            report: 'You can also report a fish from the list of fish.',
            data: 'Your data',
            dataText: 'Access, rectification, erasure, restriction, objection: at the same address.',
            complaint: 'A complaint',
            complaintText: 'To the CNIL:'
        },
        fine: {
            title: 'The fine print',
            controller: 'Controller',
            controllerText: 'the publisher, above.',
            purposes: 'Purposes',
            purposesText:
                'showing your fish and its links, finding it again when you come back, protecting the tank from abuse.',
            basis: 'Legal basis',
            basisText: 'legitimate interest, GDPR Art. 6(1)(f).',
            processors: 'Processors',
            processorsText:
                'Vercel Inc. (hosting; functions in Frankfurt, pages from its worldwide network; United States, EU-US Data Privacy Framework); Upstash, Inc. (database in Frankfurt; standard contractual clauses and Data Privacy Framework).',
            logs: 'Request logs',
            logsText: 'Vercel keeps its own (IP address, browser) under its own policy.',
            backup: 'Backup',
            backupText:
                'the publisher keeps one backup of the fish and their links, never codes or reports, on a personal computer; each new one replaces the last.',
            content: 'Content',
            contentText: 'the texts and drawings belong to their authors.'
        }
    }
};

/** The shape every language follows. */
export type Dictionary = typeof en;

/** The shape of every language's words for the tank's script. */
export type TankWords = typeof enTank;
