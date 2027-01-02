// The page of a fish (docs/adr/0078-a-page-of-its-own-for-each-fish.md): `/fish/42`, `/fr/fish/42`, the home opened on
// that fish. The page writes and reads this address (src/tank/share/fish-link.ts), and the server answers it
// (server/fish-page.ts). Pure, with relative imports only, so both run it.
import { readFishNumber } from '../../shared/fish-number.ts';
import type { Lang } from './lang.ts';
import { DEFAULT_LANG, localizedPath } from './lang.ts';

/** Where the fish's pages are, in the default language. */
const FOLDER = '/fish/';

/** The path of a fish's page in a language. */
export const fishPage = (number: number, lang: Lang): string => localizedPath(`${FOLDER}${number}`, lang);

/** The path of the picture a link to a fish's page shows (server/picture/). */
export const fishPicture = (number: number, lang: Lang): string => `${fishPage(number, lang)}.png`;

/** The number of the fish whose page is at this path, in either language; undefined for any other path, and for a
 * number not as an address writes it (`readFishNumber`). vercel.json sends the server these paths and no other. */
export function fishOnPage(path: string): number | undefined {
    const base = localizedPath(path, DEFAULT_LANG);
    return base.startsWith(FOLDER) ? readFishNumber(base.slice(FOLDER.length)) : undefined;
}
