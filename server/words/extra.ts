// The owner's part of the word check ([ADR 0004](../../docs/adr/0004-moderation.md)), next to the vendored lists
// (ldnoobw.ts). Edit these lists freely: each entry is matched after lower case, accents and leetspeak are folded
// (server/words.ts), and server/words.test.ts checks them all.

/** Names nobody may take, nor dress up (N3xle1n, the-admin): the site's and its owner's. */
export const RESERVED_ANYWHERE: readonly string[] = ['nexlein', 'asciarium', 'aquarium'];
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
    'pd'
];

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
    // Common words, each the stem of a family: Saltwater, Smartwatch, Connect, Connexion, Amusement, Aboutissement,
    // Électrique, Symétrique, Specialist, Socialism, Chatterbox, Bitterling, Bitten, Chiller, Tilt, Trapping
    'saltwater',
    'twatch',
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
