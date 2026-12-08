// The owner's part of the word check ([ADR 0004](../../docs/adr/0004-moderation.md)), next to the vendored lists
// (ldnoobw.ts). Edit these lists freely: each entry is matched after lower case, accents and leetspeak are folded
// (server/words.ts), and server/words.test.ts checks them all.

/** Names nobody may take, nor dress up (N3xle1n, the-admin): the site's and its owner's. Nexlein is written with an i
 * for its l, as leetspeak reads an i as i, l or 1: NexIein, which the site's sans-serif draws as Nexlein, is refused
 * with it. */
export const RESERVED_ANYWHERE: readonly string[] = ['nexiein', 'asciarium', 'aquarium'];
/** Reserved as a word only: "Badminton" and "Downer" stay free. */
export const RESERVED_WORDS: readonly string[] = ['admin', 'owner'];

/** Short words too strong to pass even inside another one ("fishfuck"), at the cost of a rare innocent name. Every
 * other word of 4 letters or fewer counts only as a whole word, so Butterfly, Spoon, Grape or Peacock swim. */
export const ANYWHERE_EVEN_SHORT: readonly string[] = ['fuck', 'shit', 'cunt', 'twat', 'wank', 'jizz', 'slut'];

/** The owner's own words, added to the lists: spellings the lists miss, hate, and French and English abbreviations.
 * Those of 4 letters or fewer count as whole words only. The repo is public: no person's name here; hide a fish that
 * names someone with the moderation script (`npm run moderate -- hide <id>`). */
export const OWNER_WORDS: readonly string[] = [
    'fuk',
    'phuck',
    'biatch',
    'dickhead',
    'hitler',
    'nazi',
    'kys',
    'fdp',
    'ntm',
    'pd',
    // Spellings the lists miss
    'phuk',
    'fuq',
    'fck',
    'fcuk',
    'kunt',
    'kock',
    'shyt',
    'bytch',
    'konnard',
    'enkule',
    // Hate
    'chink',
    'gook',
    'kkk',
    'siegheil',
    'bougnoule',
    'bicot',
    'youpin',
    'bamboula',
    'tarlouze',
    // French insults and slang
    'batard',
    'zob',
    'teub',
    'niktamer'
];

/** The owner's words refused only as a whole word, at any length: run together, as a name reads in lower case
 * ("mydick" is the known limit), their letters could stand across two innocent words (Big Asset, Fat Assassin). */
export const WHOLE_WORDS: readonly string[] = ['dumbass', 'jackass', 'fatass', 'smartass', 'bigass'];

/** Innocent words that hold a listed one. A match is excused only when it lies wholly inside one of them, within one
 * word of the name ("Twinklefuck" and "The Rapist" are still refused); an entry of several words matches them whole,
 * in a row. "péter" folds to Peter; "tanche" is a fish, the tench. */
export const ALLOWED: readonly string[] = [
    'peter',
    'tanche',
    'twinkle',
    'spunky',
    'skeeter',
    'peacocks',
    'raccoons',
    'cocoons',
    'therapist',
    'scunthorpe',
    'shiitake',
    'swanky',
    'wankel',
    'salopette',
    'pussycat',
    'moby dick',
    // Common words, or the stem of a family: Saltwater, Smartwatch, Nightwatch, Connect, Connexion, Amusement, Aboutissement,
    // Électrique, Symétrique, Specialist, Socialism, Chatterbox, Bitterling, Bitten, Chiller, Tilt, Trapping
    'saltwater',
    'smartwatch',
    'nightwatch',
    'connect',
    'connex',
    'sement',
    'ssement',
    'ctrique',
    'etrique',
    'specialis',
    'socialis',
    'chatter',
    'bitter',
    'bitten',
    'chiller',
    'tilt',
    'rapping'
];
