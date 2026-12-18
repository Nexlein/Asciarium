// The owner's part of the word check ([ADR 0004](../../docs/adr/0004-moderation.md)), next to the vendored lists
// (ldnoobw.ts). Edit these lists freely: each entry is matched after lower case, accents and leetspeak are folded
// (server/words.ts), and server/words.test.ts checks them all.

/** The site's names and its owner's, which a site's host may not hold either, unless it is the owner's own
 * (server/links.ts). Nexlein is written with an i for its l, as leetspeak reads an i as i, l or 1: NexIein, which the
 * site's sans-serif draws as Nexlein, is refused with it. */
export const SITE_NAMES: readonly string[] = ['nexiein', 'asciarium'];
/** Names nobody may take, nor dress up (N3xle1n, the-admin): the site's, its owner's and the site's old name, which
 * stays free in a host, as anyone's aquarium may have a site. */
export const RESERVED_ANYWHERE: readonly string[] = [...SITE_NAMES, 'aquarium'];
/** Reserved as a word only: "Badminton", "Downer", "Moderato" and "Staffy" stay free. The site's roles, in English and
 * French, so no fish passes for its staff. */
export const RESERVED_WORDS: readonly string[] = [
    'admin',
    'owner',
    'administrator',
    'administrateur',
    'administratrice',
    'proprietaire',
    'moderator',
    'moderateur',
    'moderatrice',
    'modo',
    'mod',
    'staff',
    'official',
    'officiel',
    'officielle',
    'support',
    'webmaster'
];

/** Short words too strong to pass even inside another one ("fishfuck"), at the cost of a rare innocent name. Every
 * other word of 4 letters or fewer counts only as a whole word, so Butterfly, Spoon, Grape or Peacock swim. */
export const ANYWHERE_EVEN_SHORT: readonly string[] = [
    'fuck',
    'shit',
    'cunt',
    'twat',
    'wank',
    'jizz',
    'slut',
    // Hate codes of digits, which no whole word could hold alone (a name needs a letter): 14 words and 88, Heil Hitler,
    // and its reverse (https://www.adl.org/resources/hate-symbol/1488). Fish 21488 is refused with them
    '1488',
    '8814'
];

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
    'niqqa',
    'nibba',
    'nigguh',
    'niga',
    'kikes',
    'dyke',
    'phag',
    'phaggot',
    'retarded',
    'gasthejews',
    'holohoax',
    'fuhrer',
    'fuehrer',
    'klan',
    'klansman',
    'pedo',
    'paedo',
    'tafiole',
    'tantouze',
    'fiotte',
    'lopette',
    'ratonnade',
    'chinetoque',
    'niakoue',
    'salearabe',
    'salejuif',
    // Hate codes with letters: 88 with SS or HH, 14 words, white pride world wide
    // (https://www.adl.org/resources/hate-symbols/search)
    'ss88',
    'hh88',
    'ss1488',
    '14words',
    'wpww',
    // Self-harm incitement
    'killyourself',
    'killurself',
    'killyoself',
    'killyaself',
    'hangyourself',
    'neckyourself',
    'drinkbleach',
    'suicidetoi',
    'vatesuicider',
    'vatependre',
    // Sexual words the lists miss: one couille, porn with two letters swapped
    'couille',
    'pron',
    // Well-known adult sites, so none is a fish's site: the adult category of Similarweb's top websites, December 2026
    // (https://www.similarweb.com/top-websites/adult/), and two of the oldest, redtube and youporn
    'pornhub',
    'xvideos',
    'xhamster',
    'xnxx',
    'ixxx',
    'stripchat',
    'eporner',
    'chaturbate',
    'onlyfans',
    'faphouse',
    'tnaflix',
    'youporn',
    // French insults and slang
    'batard',
    'zob',
    'teub',
    'niktamer'
];

/** The owner's words refused only as a whole word, at any length: run together, as a name reads in lower case
 * ("mydick" is the known limit), their letters could stand across two innocent words (Big Asset, Fat Assassin). */
export const WHOLE_WORDS: readonly string[] = [
    'dumbass',
    'jackass',
    'fatass',
    'smartass',
    'bigass',
    // Slurs, hate and self-harm incitement that names read across (Sara Howard, Bayou Treasure, Chin Tokyo,
    // Tortue Toinette)
    'raton',
    'ratons',
    'youtre',
    'chintok',
    'rahowa',
    '88ss',
    'tuetoi',
    'pendstoi',
    // Insults and sexual words that names read across (Bacon Asset, Monique Rose, Jasper Martin, Tess Eggs)
    'conasse',
    'niquer',
    'sperm',
    'seggs',
    // Adult sites, which names read across (Jerome, Miss Avril, Fred Tuber, Live Jasmine)
    'erome',
    'missav',
    'redtube',
    'livejasmin'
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
    // French for raccoon; Raton alone stays refused, as the slur
    'raton laveur',
    'sperm whale',
    'van dyke',
    // Flotte, Flotteur: a fleet, a float; Mood, which reads as Mod with its o twice; to picnic, in French
    'flotte',
    'mood',
    'pique niquer',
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
