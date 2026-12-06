// The page's words in English. src/i18n/fr.ts has the same keys: its type, Dictionary, makes tsc check it. Texts
// signed off by the owner on 2026-12-05, to revisit once he sees the page.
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
