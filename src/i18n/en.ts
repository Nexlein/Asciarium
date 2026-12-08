// The page's words in English. src/i18n/fr.ts has the same keys: its type, Dictionary, makes tsc check it. Texts signed
// off by the owner on 2026-12-05 (the tank's on 2026-12-06, the share picture's description on 2026-12-07), to revisit
// once he sees the page.
export const en = {
    page: {
        title: 'Asciarium · nexlein.dev',
        description: 'A shared ASCII aquarium: every visitor adds one fish, and everyone watches them swim.',
        shareImageAlt: 'ASCII fish of many colours swimming in a dark aquarium, under the word asciarium.',
        intro: 'One fish per visitor, all swimming together.',
        noScript: 'The fish need JavaScript to swim.',
        skip: 'Skip to the tank',
        footer: 'A nexlein.dev project',
        legal: 'Legal notice and privacy'
    },
    /** The tank's words, filled in by src/tank/words.ts: {count} and {number} numbers, {name} a fish's name, {names} a
     * list of names. A fish's number as English writes it; the long days are a row of the list of fish, shown and read
     * aloud. */
    tank: {
        countOne: '1 fish',
        countOther: '{count} fish',
        describedOne: '1 fish swims in the tank: {names}.',
        describedFew: '{count} fish swim in the tank: {names}.',
        describedMany: '{count} fish swim in the tank, including {names}.',
        days: '{count} d',
        number: '#{number}',
        longDaysOne: '{count} day in the tank',
        longDaysOther: '{count} days in the tank',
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
        reportAsk: 'Report {name}? This fish will be checked.',
        reportYes: 'Report',
        reportNo: 'Cancel',
        reportDone: 'Thank you, {name} has been reported.',
        reportTooMany: 'Too many reports from your network today. Try again tomorrow.',
        reportGone: 'This fish has already left the tank.',
        reportFailed: 'The report could not be sent. Try again later.'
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
        text: "This page doesn't exist, or it swam away.",
        home: 'Back to the tank'
    }
};

/** The shape every language follows. */
export type Dictionary = typeof en;
