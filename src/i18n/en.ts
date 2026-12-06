// The page's words in English. src/i18n/fr.ts has the same keys: its type, Dictionary, makes tsc check it. Texts signed
// off by the owner on 2026-12-05 (the tank's on 2026-12-06), to revisit once he sees the page.
export const en = {
    page: {
        title: 'Asciarium · nexlein.dev',
        description: 'A shared ASCII aquarium: every visitor adds one fish, and everyone watches them swim.',
        intro: 'One fish per visitor, all swimming together.',
        noScript: 'The fish need JavaScript to swim.',
        skip: 'Skip to the tank',
        footer: 'A nexlein.dev project',
        legal: 'Legal notice and privacy'
    },
    /** The tank's words, filled in by src/tank/words.ts: {count} a number, {names} a list of names. */
    tank: {
        countOne: '1 fish',
        countOther: '{count} fish',
        describedOne: '1 fish swims in the tank: {names}.',
        describedFew: '{count} fish swim in the tank: {names}.',
        describedMany: '{count} fish swim in the tank, among them {names}.',
        days: '{count} d',
        yours: 'Your fish',
        newest: 'Newest',
        empty: 'No fish yet.',
        error: 'The fish could not be loaded. Try again later.'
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
