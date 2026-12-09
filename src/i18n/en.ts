// The page's words in English. src/i18n/fr.ts has the same keys: its type, Dictionary, makes tsc check it. Texts signed
// off by the owner on 2026-12-05 (the tank's on 2026-12-06, the share picture's description on 2026-12-07), to revisit
// once he sees the page. Changed on 2026-12-09 (reports, the name's characters, a fish's first day, the sizes, the
// missing page): awaits the owner's sign-off.
import type { BODIES, EYES, SIZES, TAILS } from '../../shared/fish.ts';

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
        reportFailed: 'The report could not be sent. Try again later.'
    },
    /** Making the visitor's fish, filled in by src/tank/words.ts: {count} and {max} numbers, {name} the fish's name,
     * {colour} a colour's name and {hue} its number. The parts' names are read aloud in place of their characters; the
     * colours' names, with the number, are the slider's value as read. `drawn` says each part of a fish drawn at random
     * to screen readers, {part} a part's name and {value} its shape, colour or size; `tailColours` are the colours' names
     * for the tail, there and on its slider, which French agrees with "queue". */
    maker: {
        make: 'Make your fish',
        title: 'Your fish',
        name: 'Name',
        count: '{count}/{max}',
        tail: 'Tail',
        body: 'Body',
        eye: 'Eye',
        size: 'Size',
        colour: 'Colour',
        hue: '{colour}, {hue}',
        ink: 'No colour',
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
    }
};

/** The shape every language follows. */
export type Dictionary = typeof en;
