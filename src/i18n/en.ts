// The page's words in English. src/i18n/fr.ts has the same keys: its type, Dictionary, makes tsc check it. Texts signed
// off by the owner on 2026-12-05 (the tank's on 2026-12-06, the share picture's description on 2026-12-07), to revisit
// once he sees the page. Changed on 2026-12-09 (reports, the name's characters, a fish's first day, the sizes, the
// missing page) and on 2026-12-13 (Download, the date on a fish's picture): awaits the owner's sign-off. The search
// by link's signed off for V1 on 2026-12-14.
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
    },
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
    }
};

/** The shape every language follows. */
export type Dictionary = typeof en;
