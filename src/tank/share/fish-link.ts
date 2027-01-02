// A link to a fish (docs/adr/0039-a-link-to-a-fish.md): the address of its page in the visitor's language, `/fish/42`
// (src/core/fish-page.ts), or the one links had before, `/?fish=42`, still read. Opened, the tank brings that fish in
// first and holds it, its card open (attention.ts); copied from its card, the list's foot, or beside the line that says
// it was just made (share/share-button.ts).
import { readFishNumber } from '../../../shared/fish-number.ts';
import { fishOnPage, fishPage } from '../../core/fish-page.ts';
import type { Lang } from '../../core/lang.ts';
import { COPY } from '../pixel-art/icons.ts';
import { WORDS } from '../../i18n/dictionaries.ts';
import { copyText, outcome } from './outcome.ts';

/** The query parameter that names a fish by its number, in the links from before each fish had its page. */
const PARAMETER = 'fish';

/** The address that brings this fish: its page on this site, in this language. */
export const fishLink = (number: number, lang: Lang): string => `${location.origin}${fishPage(number, lang)}`;

/** The number of the fish an address names, by its path or by its query, if it is one as an address writes it
 * (readFishNumber). */
export function linkedNumber({ pathname, search }: Pick<Location, 'pathname' | 'search'>): number | undefined {
    return fishOnPage(pathname) ?? readFishNumber(new URLSearchParams(search).get(PARAMETER) ?? '');
}

/** A press's copy of a fish's link, given its number: what became of it shows in `icon` and is given to `say`. */
export function linkCopier(
    icon: HTMLElement,
    lang: Lang,
    say: (text: string) => void
): (number: number) => Promise<void> {
    const { linkCopied, copyFailed } = WORDS[lang].tank;
    const tell = outcome(icon, COPY, say);
    return async (number) => {
        const isCopied = await copyText(fishLink(number, lang));
        tell(isCopied, isCopied ? linkCopied : copyFailed);
    };
}
